import { z } from 'zod';
import { ACTION_REGISTRY } from '@/lib/actions/registry';
import type { PlannerPlan, Role, ValidatedStep } from '@/lib/types';

const RawStepSchema = z.object({
  id: z.string().min(1),
  action: z.string().min(1),
  params: z.record(z.unknown()).default({}),
});

const RawPlanSchema = z.object({
  steps: z.array(RawStepSchema),
  clarification: z.string().nullable(),
});

const TEMPLATE_RE = /^\{\{([a-zA-Z0-9_-]+)\.([a-zA-Z0-9_.-]+)\}\}$/;

export function isTemplateRef(value: unknown): boolean {
  return typeof value === 'string' && TEMPLATE_RE.test(value.trim());
}

export function extractTemplateRefs(params: Record<string, unknown>): Array<{
  field: string;
  stepId: string;
  path: string;
}> {
  const refs: Array<{ field: string; stepId: string; path: string }> = [];
  for (const [field, value] of Object.entries(params)) {
    if (typeof value === 'string') {
      const match = value.trim().match(TEMPLATE_RE);
      if (match) {
        refs.push({ field, stepId: match[1], path: match[2] });
      }
    }
  }
  return refs;
}

export interface PlanValidationResult {
  valid: boolean;
  plan?: PlannerPlan;
  errors: string[];
}

export function validatePlanStructure(raw: unknown): PlanValidationResult {
  const parsed = RawPlanSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'plan'}: ${i.message}`),
    };
  }

  const plan = parsed.data;
  if (plan.clarification && plan.clarification.trim().length > 0) {
    if (plan.steps.length > 0) {
      return {
        valid: false,
        errors: ['When clarification is non-null, steps must be an empty array [].'],
      };
    }
    return { valid: true, plan: { steps: [], clarification: plan.clarification.trim() }, errors: [] };
  }

  if (plan.steps.length === 0) {
    return {
      valid: false,
      errors: ['Plan must include at least one step or a clarification question.'],
    };
  }

  const errors: string[] = [];
  const seenIds = new Set<string>();

  for (const step of plan.steps) {
    if (seenIds.has(step.id)) {
      errors.push(`Duplicate step id '${step.id}'.`);
      continue;
    }

    const actionDef = ACTION_REGISTRY[step.action];
    if (!actionDef) {
      errors.push(`Unknown unregistered action '${step.action}' in step '${step.id}'.`);
      seenIds.add(step.id);
      continue;
    }

    // Validate template references point strictly to earlier steps
    const refs = extractTemplateRefs(step.params);
    for (const ref of refs) {
      if (!seenIds.has(ref.stepId)) {
        errors.push(
          `Step '${step.id}' field '${ref.field}' references unknown or later step '${ref.stepId}'.`
        );
      }
    }

    // Validate params against Zod schema (replacing template placeholders with safe dummy strings if needed)
    const paramsForCheck: Record<string, unknown> = { ...step.params };
    if (step.action === 'navigate' && isTemplateRef(paramsForCheck.route)) {
      paramsForCheck.route = '/payments';
    }
    const paramResult = actionDef.paramsSchema.safeParse(paramsForCheck);
    if (!paramResult.success) {
      for (const issue of paramResult.error.issues) {
        errors.push(
          `Step '${step.id}' (${step.action}) invalid param '${issue.path.join('.')}': ${issue.message}`
        );
      }
    }

    seenIds.add(step.id);
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    plan: {
      steps: plan.steps,
      clarification: null,
    },
    errors: [],
  };
}

export function attachPermissions(plan: PlannerPlan, role: Role): ValidatedStep[] {
  return plan.steps.map((step) => {
    const actionDef = ACTION_REGISTRY[step.action];
    if (!actionDef) {
      return {
        ...step,
        description: 'Unregistered action',
        riskLevel: 'high',
        allowedRoles: [],
        permitted: false,
        permissionError: `Action '${step.action}' is not registered.`,
        idempotent: false,
      };
    }

    const permitted = actionDef.allowedRoles.includes(role);
    return {
      ...step,
      description: actionDef.description,
      riskLevel: actionDef.riskLevel,
      allowedRoles: actionDef.allowedRoles,
      permitted,
      permissionError: permitted
        ? null
        : `Role '${role}' is not permitted to execute '${step.action}' (requires: ${actionDef.allowedRoles.join(', ')}).`,
      idempotent: actionDef.idempotent,
    };
  });
}
