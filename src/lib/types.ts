export type Role = 'viewer' | 'analyst' | 'admin';

export type RiskLevel = 'low' | 'medium' | 'high';

export type StepStatus =
  | 'pending'
  | 'running'
  | 'retrying'
  | 'success'
  | 'failed'
  | 'blocked';

export type FailureInjectionMode = 'none' | 'transient' | 'hard';

export interface SessionUser {
  userId: string;
  userName: string;
  role: Role;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  price_cents: number;
  fee_rate_bps: number;
  settlement_hours: number;
  uptime_sla: string;
  supported_currencies: string;
  fraud_protection_tier: string;
  stock_status: 'in_stock' | 'limited' | 'waitlist';
  description: string;
}

export interface Order {
  id: string;
  customer_name: string;
  customer_email: string;
  product_id: string;
  product_name?: string;
  quantity: number;
  total_cents: number;
  status: 'paid' | 'pending' | 'failed' | 'refunded' | 'processing';
  created_at: string;
}

export interface Payment {
  id: string;
  order_id: string;
  customer_name: string;
  amount_cents: number;
  currency: string;
  method: string;
  card_last4: string;
  status: 'succeeded' | 'failed' | 'refunded' | 'pending';
  failure_code: string | null;
  failure_reason: string | null;
  failure_diagnosis: string | null;
  gateway_txn_id: string;
  retry_count: number;
  refunded_at: string | null;
  refund_reason: string | null;
  created_at: string;
}

export interface ReportRecord {
  id: string;
  title: string;
  period: string;
  report_type: string;
  total_orders: number;
  total_revenue_cents: number;
  succeeded_payments: number;
  failed_payments: number;
  refunded_payments: number;
  summary_json: string;
  created_by: string;
  created_at: string;
}

export interface AuditLogEntry {
  id: number;
  run_id: string;
  timestamp: string;
  user_name: string;
  role: Role;
  intent: string;
  plan_json: string;
  step_id: string;
  action: string;
  params_json: string;
  status: string;
  error: string | null;
  before_state_json: string | null;
  after_state_json: string | null;
}

export interface PlannedStep {
  id: string;
  action: string;
  params: Record<string, unknown>;
}

export interface PlannerPlan {
  steps: PlannedStep[];
  clarification: string | null;
}

export interface ValidatedStep extends PlannedStep {
  description: string;
  riskLevel: RiskLevel;
  allowedRoles: Role[];
  permitted: boolean;
  permissionError: string | null;
  idempotent: boolean;
}

export interface UIEffect {
  type:
    | 'navigate'
    | 'apply_filter'
    | 'select_products'
    | 'set_comparison'
    | 'set_payment_detail'
    | 'set_diagnosis'
    | 'set_report'
    | 'download_csv'
    | 'refresh_data';
  payload: Record<string, unknown>;
}

export interface FilterState {
  products: { q: string; category: string };
  orders: { q: string; status: string };
  payments: { q: string; status: string; failureCode: string };
  history: { status: string; action: string };
}

export interface UIContext {
  currentRoute: string;
  selectedProductIds: string[];
  selectedPaymentId: string | null;
  activeFilters: FilterState;
}
