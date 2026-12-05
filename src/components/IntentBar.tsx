'use client';

import { usePathname } from 'next/navigation';
import { Sparkles, ArrowRight, Loader2, RotateCcw } from 'lucide-react';
import { useIntentStore } from '@/store/useIntentStore';
import type { PlannerPlan, UIContext, ValidatedStep } from '@/lib/types';

const DEMO_INTENTS = [
  'Compare these three products',
  'Find why payment PAY-1003 failed',
  "Prepare a report using last month's data",
  'Refund payment PAY-1005',
  'fix the payment',
];

export function IntentBar() {
  const pathname = usePathname();
  const {
    intentInput,
    setIntentInput,
    workflowStatus,
    setWorkflowStatus,
    setClarificationMessage,
    setPlannerSource,
    setPlanSteps,
    initStepStates,
    setLastError,
    resetWorkflow,
    selectedProductIds,
    selectedPaymentId,
    filters,
  } = useIntentStore();

  async function handlePlan(overrideIntent?: string) {
    const intent = (overrideIntent ?? intentInput).trim();
    if (!intent) return;
    if (overrideIntent !== undefined) {
      setIntentInput(overrideIntent);
    }

    setWorkflowStatus('planning');
    setClarificationMessage(null);
    setLastError(null);
    setPlanSteps([]);

    const uiContext: UIContext = {
      currentRoute: pathname || '/payments',
      selectedProductIds,
      selectedPaymentId,
      activeFilters: filters,
    };

    try {
      const res = await fetch('/api/intent/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent, uiContext }),
      });
      const data = (await res.json()) as {
        plan?: PlannerPlan;
        validatedSteps?: ValidatedStep[];
        source?: 'gemini' | 'fallback';
        error?: string;
      };

      if (!res.ok || !data.plan) {
        setWorkflowStatus('failed');
        setLastError(data.error || 'Failed to build workflow plan.');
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
    } catch (err) {
      setWorkflowStatus('failed');
      setLastError(err instanceof Error ? err.message : 'Network error planning intent.');
    }
  }

  const isBusy = workflowStatus === 'planning' || workflowStatus === 'running';

  return (
    <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
      <div className="mx-auto max-w-[1440px]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handlePlan();
          }}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-600" />
            <input
              type="text"
              value={intentInput}
              onChange={(e) => setIntentInput(e.target.value)}
              placeholder='Type an objective (e.g. "Find why payment PAY-1003 failed" or "Prepare a report using last month&apos;s data")...'
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200"
              disabled={isBusy}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isBusy || !intentInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {workflowStatus === 'planning' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Planning...
                </>
              ) : (
                <>
                  Plan Workflow
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
            {workflowStatus !== 'idle' && (
              <button
                type="button"
                onClick={resetWorkflow}
                disabled={isBusy}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                title="Reset workflow"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-400">Demo intents:</span>
          {DEMO_INTENTS.map((demo) => (
            <button
              key={demo}
              type="button"
              disabled={isBusy}
              onClick={() => void handlePlan(demo)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
            >
              {demo}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
