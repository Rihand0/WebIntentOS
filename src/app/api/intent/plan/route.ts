import { NextRequest, NextResponse } from 'next/server';
import { getServerSession, unauthenticated, rejectCrossOrigin } from '@/lib/auth/session';
import { planWithFallback } from '@/lib/planner/fallback';
import { callGeminiPlanner, isGeminiConfigured } from '@/lib/planner/gemini';
import { attachPermissions, validatePlanStructure } from '@/lib/planner/validator';
import type { PlannerPlan, UIContext } from '@/lib/types';

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return unauthenticated();
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;

  let body: {
    intent?: string;
    uiContext?: UIContext;
    previousError?: string | null;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const intent = body.intent?.trim();
  if (!intent) {
    return NextResponse.json({ error: 'Intent string is required' }, { status: 400 });
  }

  let plan: PlannerPlan | null = null;
  let source: 'gemini' | 'fallback' = 'fallback';

  if (isGeminiConfigured()) {
    try {
      const rawAttempt1 = await callGeminiPlanner({
        intent,
        uiContext: body.uiContext,
        previousError: body.previousError,
      });

      const validation1 = validatePlanStructure(rawAttempt1);
      if (validation1.valid && validation1.plan) {
        plan = validation1.plan;
        source = 'gemini';
      } else {
        // Retry Gemini once with the exact validation error
        const validationError = validation1.errors.join('; ');
        const rawAttempt2 = await callGeminiPlanner({
          intent,
          uiContext: body.uiContext,
          previousError: body.previousError,
          validationErrorToFix: validationError,
          badPreviousOutput: rawAttempt1,
        });

        const validation2 = validatePlanStructure(rawAttempt2);
        if (validation2.valid && validation2.plan) {
          plan = validation2.plan;
          source = 'gemini';
        } else {
          // Invalid twice -> ask the user rather than running an invalid plan
          plan = {
            steps: [],
            clarification: `I could not construct a valid action plan (${validation2.errors.join(
              '; '
            )}). Please clarify your request with exact IDs or target page.`,
          };
          source = 'gemini';
        }
      }
    } catch {
      // Gemini call failed (network/quota/key issue) -> fall back to deterministic parser
      plan = planWithFallback(intent, body.uiContext);
      source = 'fallback';
    }
  } else {
    plan = planWithFallback(intent, body.uiContext);
    source = 'fallback';
  }

  const fallbackValidation = validatePlanStructure(plan);
  if (!fallbackValidation.valid || !fallbackValidation.plan) {
    return NextResponse.json(
      {
        error: fallbackValidation.errors.join('; '),
      },
      { status: 422 }
    );
  }

  const finalPlan = fallbackValidation.plan;
  const validatedSteps = attachPermissions(finalPlan, session.role);

  return NextResponse.json({
    source,
    role: session.role,
    plan: finalPlan,
    validatedSteps,
  });
}
