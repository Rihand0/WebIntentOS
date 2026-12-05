'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useIntentStore } from '@/store/useIntentStore';
import type { StepStatus, UIEffect, ValidatedStep } from '@/lib/types';

function StatusPill({ status }: { status: StepStatus }) {
  const styles: Record<StepStatus, string> = {
    pending: 'bg-slate-100 text-slate-600',
    running: 'bg-indigo-100 text-indigo-700',
    retrying: 'bg-amber-100 text-amber-800',
    success: 'bg-emerald-100 text-emerald-700',
    failed: 'bg-rose-100 text-rose-700',
    blocked: 'bg-red-100 text-red-800',
  };
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase ${styles[status]}`}>
      {status}
    </span>
  );
}

function StatusIcon({ status }: { status: StepStatus }) {
  switch (status) {
    case 'running':
    case 'retrying':
      return <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />;
    case 'success':
      return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
    case 'failed':
      return <XCircle className="h-4 w-4 text-rose-600" />;
    case 'blocked':
      return <ShieldAlert className="h-4 w-4 text-red-700" />;
    default:
      return <Clock className="h-4 w-4 text-slate-400" />;
  }
}

export function WorkflowPanel() {
  const router = useRouter();
  const {
    intentInput,
    workflowStatus,
    setWorkflowStatus,
    clarificationMessage,
    setClarificationMessage,
    plannerSource,
    planSteps,
    stepStates,
    initStepStates,
    updateStepState,
    lastRunId,
    setLastRunId,
    lastError,
    setLastError,
    failureInjection,
    applyUIEffect,
    setPlanSteps,
    setPlannerSource,
    selectedProductIds,
    selectedPaymentId,
    filters,
  } = useIntentStore();

  const [confirmedHighRisk, setConfirmedHighRisk] = useState(false);

  const hasBlocked = planSteps.some((s) => !s.permitted);
  const hasHighRisk = planSteps.some((s) => s.riskLevel === 'high');

  async function handleExecute() {
    if (planSteps.length === 0 || hasBlocked) return;
    if (hasHighRisk && !confirmedHighRisk) return;

    setWorkflowStatus('running');
    setLastError(null);
    initStepStates(planSteps);

    try {
      const response = await fetch('/api/intent/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: intentInput,
          steps: planSteps.map(({ id, action, params }) => ({ id, action, params })),
          confirmedHighRisk,
          failureInjection,
        }),
      });

      if (!response.ok || !response.body) {
        const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
        setWorkflowStatus('failed');
        setLastError(errPayload.error || `Execution failed (${response.status})`);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventName = 'message';
          let dataLine = '';
          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLine += line.slice(5).trim();
            }
          }
          if (!dataLine) continue;

          const payload = JSON.parse(dataLine) as Record<string, unknown>;
          handleSseEvent(eventName, payload);
        }
      }
    } catch (err) {
      setWorkflowStatus('failed');
      setLastError(err instanceof Error ? err.message : 'Stream execution failed.');
    } finally {
      setConfirmedHighRisk(false);
    }
  }

  function handleSseEvent(eventName: string, payload: Record<string, unknown>) {
    switch (eventName) {
      case 'run:start': {
        setLastRunId(String(payload.runId || ''));
        break;
      }
      case 'step:start': {
        const stepId = String(payload.stepId);
        updateStepState(stepId, {
          status: 'running',
          attempts: Number(payload.attempt ?? 1),
          error: undefined,
        });
        break;
      }
      case 'step:retry': {
        const stepId = String(payload.stepId);
        updateStepState(stepId, {
          status: 'retrying',
          attempts: Number(payload.attempt ?? 1),
          error: String(payload.reason || 'Retrying transient error...'),
        });
        break;
      }
      case 'step:success': {
        const stepId = String(payload.stepId);
        updateStepState(stepId, {
          status: 'success',
          attempts: Number(payload.attempt ?? 1),
          output: payload.output,
          verified: Boolean(payload.verified),
          verificationMessage: payload.verificationMessage
            ? String(payload.verificationMessage)
            : undefined,
          error: undefined,
        });
        break;
      }
      case 'step:blocked': {
        const stepId = String(payload.stepId);
        updateStepState(stepId, {
          status: 'blocked',
          error: String(payload.error || 'Blocked by permissions'),
        });
        break;
      }
      case 'step:failed': {
        const stepId = String(payload.stepId);
        updateStepState(stepId, {
          status: 'failed',
          attempts: Number(payload.attempt ?? 1),
          error: String(payload.error || 'Step failed'),
        });
        break;
      }
      case 'ui:effect': {
        const effect = payload.effect as UIEffect | undefined;
        if (effect) {
          applyUIEffect(effect, (route) => router.push(route));
        }
        break;
      }
      case 'run:complete': {
        const status = String(payload.status || 'completed');
        if (status === 'completed') {
          setWorkflowStatus('completed');
        } else {
          setWorkflowStatus('failed');
          if (payload.error) {
            setLastError(String(payload.error));
          }
        }
        break;
      }
    }
  }

  async function handleReplan() {
    setWorkflowStatus('planning');
    setLastError(null);
    const res = await fetch('/api/intent/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intent: intentInput,
        previousError: lastError,
        uiContext: {
          currentRoute: typeof window !== 'undefined' ? window.location.pathname : '/payments',
          selectedProductIds,
          selectedPaymentId,
          activeFilters: filters,
        },
      }),
    });
    const data = (await res.json()) as {
      plan?: { steps: ValidatedStep[]; clarification: string | null };
      validatedSteps?: ValidatedStep[];
      source?: 'gemini' | 'fallback';
      error?: string;
    };
    if (!res.ok || !data.plan) {
      setWorkflowStatus('failed');
      setLastError(data.error || 'Replan failed.');
      return;
    }
    setPlannerSource(data.source ?? 'fallback');
    if (data.plan.clarification) {
      setClarificationMessage(data.plan.clarification);
      setPlanSteps([]);
      setWorkflowStatus('clarification');
      return;
    }
    const steps = data.validatedSteps ?? [];
    setPlanSteps(steps);
    initStepStates(steps);
    setWorkflowStatus('preview');
  }

  return (
    <aside className="flex w-full flex-col border-t border-slate-200 bg-white lg:w-96 lg:shrink-0 lg:border-l lg:border-t-0">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Workflow Execution</h2>
          <p className="text-xs text-slate-500">
            {plannerSource ? `Planner: ${plannerSource.toUpperCase()}` : 'Intent -> Plan -> Verify -> Audit'}
          </p>
        </div>
        {lastRunId && (
          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
            {lastRunId}
          </span>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {workflowStatus === 'idle' && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-500">
            Enter an objective above or click a demo intent. WebIntentOS will build the shortest
            verified workflow, preview permissions & risks, and stream live execution updates here.
          </div>
        )}

        {workflowStatus === 'clarification' && clarificationMessage && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
            <div className="flex items-start gap-2.5">
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                  Clarification Needed
                </p>
                <p className="text-sm text-amber-950">{clarificationMessage}</p>
                <p className="text-xs text-amber-700">
                  Refine your objective in the intent bar above and plan again.
                </p>
              </div>
            </div>
          </div>
        )}

        {lastError && (
          <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="space-y-2">
                <p className="font-semibold">Execution Halted</p>
                <p>{lastError}</p>
                {workflowStatus === 'failed' && intentInput.trim() && (
                  <button
                    type="button"
                    onClick={() => void handleReplan()}
                    className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Replan Workflow
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {planSteps.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {workflowStatus === 'preview' ? 'Plan Preview' : 'Live Timeline'} ({planSteps.length}{' '}
                {planSteps.length === 1 ? 'step' : 'steps'})
              </span>
              {hasHighRisk && (
                <span className="rounded bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                  HIGH RISK
                </span>
              )}
            </div>

            <ol className="space-y-2.5">
              {planSteps.map((step, idx) => {
                const runtime = stepStates[step.id] ?? {
                  status: step.permitted ? 'pending' : 'blocked',
                  attempts: 0,
                };
                return (
                  <li
                    key={step.id}
                    className={`rounded-lg border p-3 text-xs ${
                      runtime.status === 'blocked' || runtime.status === 'failed'
                        ? 'border-rose-200 bg-rose-50/50'
                        : runtime.status === 'success'
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : runtime.status === 'running' || runtime.status === 'retrying'
                        ? 'border-indigo-300 bg-indigo-50/50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusIcon status={runtime.status} />
                        <span className="font-mono font-semibold text-slate-900">
                          {idx + 1}. {step.action}
                        </span>
                      </div>
                      <StatusPill status={runtime.status} />
                    </div>

                    <p className="mt-1 text-slate-600">{step.description}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${
                          step.riskLevel === 'high'
                            ? 'bg-rose-100 text-rose-700'
                            : step.riskLevel === 'medium'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Risk: {step.riskLevel}
                      </span>
                      {runtime.attempts > 1 && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                          Attempts: {runtime.attempts}
                        </span>
                      )}
                      {runtime.verified && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                          DB Verified
                        </span>
                      )}
                    </div>

                    <pre className="mt-2 overflow-x-auto rounded bg-slate-900/95 p-2 font-mono text-[11px] text-slate-100">
                      {JSON.stringify(step.params, null, 2)}
                    </pre>

                    {runtime.verificationMessage && (
                      <p className="mt-1.5 text-[11px] text-emerald-700">
                        Verified: {runtime.verificationMessage}
                      </p>
                    )}
                    {runtime.error && (
                      <p className="mt-1.5 font-medium text-rose-700">{runtime.error}</p>
                    )}
                  </li>
                );
              })}
            </ol>

            {workflowStatus === 'preview' && (
              <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                {hasBlocked ? (
                  <p className="text-xs font-medium text-rose-700">
                    Execution blocked: one or more steps require elevated permissions. Switch roles
                    above to run this workflow.
                  </p>
                ) : (
                  <>
                    {hasHighRisk && (
                      <label className="flex cursor-pointer items-start gap-2 rounded border border-rose-200 bg-rose-50 p-2 text-xs text-rose-900">
                        <input
                          type="checkbox"
                          checked={confirmedHighRisk}
                          onChange={(e) => setConfirmedHighRisk(e.target.checked)}
                          className="mt-0.5 rounded border-rose-300 text-rose-600"
                        />
                        <span>
                          I confirm executing this <strong>high-risk payment mutation</strong> on
                          live database records.
                        </span>
                      </label>
                    )}

                    <button
                      type="button"
                      disabled={hasHighRisk && !confirmedHighRisk}
                      onClick={() => void handleExecute()}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                        hasHighRisk
                          ? 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      <Play className="h-4 w-4" />
                      {hasHighRisk ? 'Confirm & Run High-Risk Plan' : 'Run Workflow'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
