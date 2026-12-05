'use client';

import { create } from 'zustand';
import type {
  FailureInjectionMode,
  FilterState,
  Product,
  ReportRecord,
  Role,
  SessionUser,
  StepStatus,
  UIEffect,
  ValidatedStep,
} from '@/lib/types';

export interface StepRuntimeState {
  status: StepStatus;
  attempts: number;
  output?: unknown;
  error?: string;
  verified?: boolean;
  verificationMessage?: string;
}

export type WorkflowStatus =
  | 'idle'
  | 'planning'
  | 'preview'
  | 'clarification'
  | 'running'
  | 'completed'
  | 'failed';

export interface DiagnosisBanner {
  paymentId: string;
  failureCode: string | null;
  failureReason: string | null;
  diagnosis: string;
  retryable: boolean;
  recommendedAction: string;
}

interface IntentStoreState {
  session: SessionUser;
  setSession: (session: SessionUser) => void;

  selectedProductIds: string[];
  toggleProductSelection: (id: string) => void;
  setSelectedProductIds: (ids: string[]) => void;

  comparisonProducts: Product[] | null;
  setComparisonProducts: (products: Product[] | null) => void;

  selectedPaymentId: string | null;
  setSelectedPaymentId: (id: string | null) => void;

  activeDiagnosis: DiagnosisBanner | null;
  setActiveDiagnosis: (diag: DiagnosisBanner | null) => void;

  latestReport: ReportRecord | null;
  setLatestReport: (report: ReportRecord | null) => void;

  filters: FilterState;
  setPageFilter: <K extends keyof FilterState>(
    page: K,
    patch: Partial<FilterState[K]>
  ) => void;

  dataVersion: number;
  bumpDataVersion: () => void;

  failureInjection: FailureInjectionMode;
  setFailureInjection: (mode: FailureInjectionMode) => void;

  intentInput: string;
  setIntentInput: (val: string) => void;

  workflowStatus: WorkflowStatus;
  setWorkflowStatus: (status: WorkflowStatus) => void;

  clarificationMessage: string | null;
  setClarificationMessage: (msg: string | null) => void;

  plannerSource: 'gemini' | 'fallback' | null;
  setPlannerSource: (src: 'gemini' | 'fallback' | null) => void;

  planSteps: ValidatedStep[];
  setPlanSteps: (steps: ValidatedStep[]) => void;

  stepStates: Record<string, StepRuntimeState>;
  initStepStates: (steps: ValidatedStep[]) => void;
  updateStepState: (stepId: string, patch: Partial<StepRuntimeState>) => void;

  lastRunId: string | null;
  setLastRunId: (id: string | null) => void;

  lastError: string | null;
  setLastError: (err: string | null) => void;

  resetWorkflow: () => void;
  applyUIEffect: (effect: UIEffect, navigateFn: (route: string) => void) => void;
}

export const useIntentStore = create<IntentStoreState>((set, get) => ({
  session: {
    userId: 'usr_analyst',
    userName: 'Jordan Chen (Analyst)',
    role: 'analyst' as Role,
  },
  setSession: (session) => set({ session }),

  selectedProductIds: [],
  toggleProductSelection: (id) =>
    set((state) => {
      const exists = state.selectedProductIds.includes(id);
      return {
        selectedProductIds: exists
          ? state.selectedProductIds.filter((item) => item !== id)
          : [...state.selectedProductIds, id],
      };
    }),
  setSelectedProductIds: (ids) => set({ selectedProductIds: ids }),

  comparisonProducts: null,
  setComparisonProducts: (products) => set({ comparisonProducts: products }),

  selectedPaymentId: null,
  setSelectedPaymentId: (id) => set({ selectedPaymentId: id }),

  activeDiagnosis: null,
  setActiveDiagnosis: (diag) => set({ activeDiagnosis: diag }),

  latestReport: null,
  setLatestReport: (report) => set({ latestReport: report }),

  filters: {
    products: { q: '', category: 'all' },
    orders: { q: '', status: 'all' },
    payments: { q: '', status: 'all', failureCode: 'all' },
    history: { status: 'all', action: 'all' },
  },
  setPageFilter: (page, patch) =>
    set((state) => ({
      filters: {
        ...state.filters,
        [page]: {
          ...state.filters[page],
          ...patch,
        },
      },
    })),

  dataVersion: 0,
  bumpDataVersion: () => set((state) => ({ dataVersion: state.dataVersion + 1 })),

  failureInjection: 'none',
  setFailureInjection: (mode) => set({ failureInjection: mode }),

  intentInput: '',
  setIntentInput: (val) => set({ intentInput: val }),

  workflowStatus: 'idle',
  setWorkflowStatus: (status) => set({ workflowStatus: status }),

  clarificationMessage: null,
  setClarificationMessage: (msg) => set({ clarificationMessage: msg }),

  plannerSource: null,
  setPlannerSource: (src) => set({ plannerSource: src }),

  planSteps: [],
  setPlanSteps: (steps) => set({ planSteps: steps }),

  stepStates: {},
  initStepStates: (steps) => {
    const initial: Record<string, StepRuntimeState> = {};
    for (const step of steps) {
      initial[step.id] = {
        status: step.permitted ? 'pending' : 'blocked',
        attempts: 0,
        error: step.permissionError ?? undefined,
      };
    }
    set({ stepStates: initial });
  },
  updateStepState: (stepId, patch) =>
    set((state) => ({
      stepStates: {
        ...state.stepStates,
        [stepId]: {
          ...(state.stepStates[stepId] ?? { status: 'pending', attempts: 0 }),
          ...patch,
        },
      },
    })),

  lastRunId: null,
  setLastRunId: (id) => set({ lastRunId: id }),

  lastError: null,
  setLastError: (err) => set({ lastError: err }),

  resetWorkflow: () =>
    set({
      workflowStatus: 'idle',
      clarificationMessage: null,
      plannerSource: null,
      planSteps: [],
      stepStates: {},
      lastRunId: null,
      lastError: null,
    }),

  applyUIEffect: (effect, navigateFn) => {
    const state = get();
    switch (effect.type) {
      case 'navigate': {
        const route = String(effect.payload.route || '/payments');
        navigateFn(route);
        break;
      }
      case 'apply_filter': {
        const page = effect.payload.page as keyof FilterState;
        const filters = (effect.payload.filters || {}) as Record<string, string>;
        if (page && state.filters[page]) {
          state.setPageFilter(page, filters as Partial<FilterState[typeof page]>);
        }
        break;
      }
      case 'select_products': {
        const productIds = (effect.payload.productIds || []) as string[];
        state.setSelectedProductIds(productIds);
        break;
      }
      case 'set_comparison': {
        const products = (effect.payload.products || []) as Product[];
        const productIds = products.map((p) => p.id);
        state.setSelectedProductIds(productIds);
        state.setComparisonProducts(products);
        break;
      }
      case 'set_payment_detail': {
        const paymentId = String(effect.payload.paymentId || '');
        if (paymentId) {
          state.setSelectedPaymentId(paymentId);
        }
        break;
      }
      case 'set_diagnosis': {
        const diag = effect.payload as unknown as DiagnosisBanner;
        state.setActiveDiagnosis(diag);
        break;
      }
      case 'set_report': {
        const report = effect.payload.report as ReportRecord | undefined;
        if (report) {
          state.setLatestReport(report);
        }
        break;
      }
      case 'download_csv': {
        const url = String(effect.payload.downloadUrl || '');
        if (url && typeof window !== 'undefined') {
          const link = document.createElement('a');
          link.href = url;
          link.download = `${String(effect.payload.reportId || 'report')}.csv`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
        break;
      }
      case 'refresh_data': {
        state.bumpDataVersion();
        break;
      }
    }
  },
}));
