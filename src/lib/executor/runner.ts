import crypto from 'node:crypto';
import { ACTION_REGISTRY } from '@/lib/actions/registry';
import { getDb } from '@/lib/db';
import { appendAuditLog } from '@/lib/executor/audit';
import { validatePlanStructure } from '@/lib/planner/validator';
import type { FailureInjectionMode, PlannedStep, SessionUser, UIEffect } from '@/lib/types';

export class TransientError extends Error {
  readonly transient = true;
  constructor(message: string) {
    super(message);
    this.name = 'TransientError';
  }
}

function getNestedValue(obj: unknown, pathExpr: string): unknown {
  const parts = pathExpr.split('.');
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

export function resolveStepParams(
  rawParams: Record<string, unknown>,
  outputsByStepId: Record<string, Record<string, unknown>>
): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};
  const templatePattern = /^\{\{([a-zA-Z0-9_-]+)\.([a-zA-Z0-9_.-]+)\}\}$/;

  for (const [key, value] of Object.entries(rawParams)) {
    if (typeof value === 'string') {
      const match = value.trim().match(templatePattern);
      if (match) {
        const [, refStepId, refPath] = match;
        const sourceOutput = outputsByStepId[refStepId];
        const resolvedVal = getNestedValue(sourceOutput, refPath);
        if (resolvedVal === undefined) {
          throw new Error(
            `Failed to resolve parameter '${key}' from '${value}': output field not found.`
          );
        }
        resolved[key] = resolvedVal;
        continue;
      }
    }
    resolved[key] = value;
  }

  return resolved;
}

export interface ExecutionStreamCallbacks {
  onEvent: (event: string, data: Record<string, unknown>) => void;
}

export async function executeWorkflowPlan(params: {
  intent: string;
  steps: PlannedStep[];
  confirmedHighRisk: boolean;
  failureInjection: FailureInjectionMode;
  getLatestSession: () => Promise<SessionUser>;
  callbacks: ExecutionStreamCallbacks;
}): Promise<{ runId: string; status: 'completed' | 'failed'; error?: string }> {
  const runId = `run_${crypto.randomBytes(4).toString('hex')}`;
  const db = getDb();
  const { callbacks } = params;

  const structureCheck = validatePlanStructure({
    steps: params.steps,
    clarification: null,
  });

  if (!structureCheck.valid || !structureCheck.plan) {
    const errMsg = `Invalid plan: ${structureCheck.errors.join('; ')}`;
    callbacks.onEvent('run:complete', { runId, status: 'failed', error: errMsg });
    return { runId, status: 'failed', error: errMsg };
  }

  const steps = structureCheck.plan.steps;

  // High-risk confirmation gate
  const hasHighRisk = steps.some((s) => ACTION_REGISTRY[s.action]?.riskLevel === 'high');
  if (hasHighRisk && !params.confirmedHighRisk) {
    const errMsg = 'High-risk action requires explicit user confirmation before execution.';
    const session = await params.getLatestSession();
    await appendAuditLog({
      runId,
      userName: session.userName,
      role: session.role,
      intent: params.intent,
      plan: steps,
      stepId: steps[0]?.id ?? 'step_1',
      action: steps[0]?.action ?? 'unknown',
      params: steps[0]?.params ?? {},
      status: 'blocked',
      error: errMsg,
      beforeState: null,
      afterState: null,
    });
    callbacks.onEvent('run:complete', { runId, status: 'failed', error: errMsg });
    return { runId, status: 'failed', error: errMsg };
  }

  callbacks.onEvent('run:start', { runId, stepCount: steps.length });

  const outputsByStepId: Record<string, Record<string, unknown>> = {};
  let injectedTransientUsed = false;

  for (let idx = 0; idx < steps.length; idx++) {
    const step = steps[idx];
    const actionDef = ACTION_REGISTRY[step.action];
    const session = await params.getLatestSession();

    if (!actionDef) {
      const errMsg = `Action '${step.action}' is not registered.`;
      await appendAuditLog({
        runId,
        userName: session.userName,
        role: session.role,
        intent: params.intent,
        plan: steps,
        stepId: step.id,
        action: step.action,
        params: step.params,
        status: 'failed',
        error: errMsg,
      });
      callbacks.onEvent('step:failed', { stepId: step.id, attempt: 1, error: errMsg });
      callbacks.onEvent('run:complete', { runId, status: 'failed', error: errMsg });
      return { runId, status: 'failed', error: errMsg };
    }

    // Re-check permission right before each step
    if (!actionDef.allowedRoles.includes(session.role)) {
      const errMsg = `Permission denied for role '${session.role}' on action '${step.action}' (requires: ${actionDef.allowedRoles.join(
        ', '
      )}).`;
      await appendAuditLog({
        runId,
        userName: session.userName,
        role: session.role,
        intent: params.intent,
        plan: steps,
        stepId: step.id,
        action: step.action,
        params: step.params,
        status: 'blocked',
        error: errMsg,
      });
      callbacks.onEvent('step:blocked', { stepId: step.id, error: errMsg });
      callbacks.onEvent('run:complete', { runId, status: 'failed', error: errMsg });
      return { runId, status: 'failed', error: errMsg };
    }

    let resolvedParams: Record<string, unknown>;
    try {
      const rawResolved = resolveStepParams(step.params, outputsByStepId);
      resolvedParams = actionDef.paramsSchema.parse(rawResolved) as Record<string, unknown>;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Parameter resolution/validation failed';
      await appendAuditLog({
        runId,
        userName: session.userName,
        role: session.role,
        intent: params.intent,
        plan: steps,
        stepId: step.id,
        action: step.action,
        params: step.params,
        status: 'failed',
        error: errMsg,
      });
      callbacks.onEvent('step:failed', { stepId: step.id, attempt: 1, error: errMsg });
      callbacks.onEvent('run:complete', { runId, status: 'failed', error: errMsg });
      return { runId, status: 'failed', error: errMsg };
    }

    const maxRetries = actionDef.idempotent ? 2 : 0;
    let attempt = 0;
    let stepSucceeded = false;
    let lastStepError = '';

    while (attempt <= maxRetries) {
      attempt += 1;
      callbacks.onEvent('step:start', { stepId: step.id, attempt });

      try {
        if (params.failureInjection === 'hard') {
          throw new Error(
            `Injected hard failure on step '${step.id}' (${step.action}): simulated non-retryable downstream error.`
          );
        }

        if (params.failureInjection === 'transient' && !injectedTransientUsed) {
          injectedTransientUsed = true;
          throw new TransientError(
            `Injected transient error on step '${step.id}' (${step.action}): simulated upstream timeout.`
          );
        }

        const execResult = await actionDef.execute(resolvedParams, {
          db,
          session,
          runId,
        });

        const verifyResult = await actionDef.verify(resolvedParams, execResult, {
          db,
          session,
          runId,
        });

        if (!verifyResult.ok) {
          throw new Error(`Post-step verification failed: ${verifyResult.message}`);
        }

        outputsByStepId[step.id] = execResult.data;

        await appendAuditLog({
          runId,
          userName: session.userName,
          role: session.role,
          intent: params.intent,
          plan: steps,
          stepId: step.id,
          action: step.action,
          params: resolvedParams,
          status: 'success',
          error: null,
          beforeState: execResult.beforeState,
          afterState: execResult.afterState,
        });

        for (const effect of execResult.uiEffects as UIEffect[]) {
          callbacks.onEvent('ui:effect', { stepId: step.id, effect });
        }

        callbacks.onEvent('step:success', {
          stepId: step.id,
          attempt,
          output: execResult.data,
          verified: true,
          verificationMessage: verifyResult.message,
        });

        stepSucceeded = true;
        break;
      } catch (err) {
        const isTransient = err instanceof TransientError && err.transient;
        const errMsg = err instanceof Error ? err.message : 'Step execution error';
        lastStepError = errMsg;

        if (isTransient && actionDef.idempotent && attempt <= maxRetries) {
          await appendAuditLog({
            runId,
            userName: session.userName,
            role: session.role,
            intent: params.intent,
            plan: steps,
            stepId: step.id,
            action: step.action,
            params: resolvedParams,
            status: 'retrying',
            error: `${errMsg} (retry ${attempt}/${maxRetries})`,
          });
          callbacks.onEvent('step:retry', {
            stepId: step.id,
            attempt,
            reason: `${errMsg} — retrying safe idempotent action (${attempt}/${maxRetries})...`,
          });
          await new Promise((r) => setTimeout(r, 250));
          continue;
        }

        const nonRetryNote =
          isTransient && !actionDef.idempotent
            ? `${errMsg} (Payment action is non-idempotent and was NOT auto-retried.)`
            : errMsg;
        lastStepError = nonRetryNote;

        await appendAuditLog({
          runId,
          userName: session.userName,
          role: session.role,
          intent: params.intent,
          plan: steps,
          stepId: step.id,
          action: step.action,
          params: resolvedParams,
          status: 'failed',
          error: nonRetryNote,
        });

        callbacks.onEvent('step:failed', {
          stepId: step.id,
          attempt,
          error: nonRetryNote,
        });
        break;
      }
    }

    if (!stepSucceeded) {
      callbacks.onEvent('run:complete', {
        runId,
        status: 'failed',
        error: lastStepError || `Step ${step.id} failed.`,
      });
      return {
        runId,
        status: 'failed',
        error: lastStepError || `Step ${step.id} failed.`,
      };
    }
  }

  callbacks.onEvent('run:complete', { runId, status: 'completed' });
  return { runId, status: 'completed' };
}
