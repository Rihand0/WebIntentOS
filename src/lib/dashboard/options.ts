export const STOCK = [
  "all", "in_stock", "limited", "waitlist",
] as const;

export const ORDER = [
  "all", "paid", "pending", "failed", "refunded", "processing",
] as const;

export const PAYMENT = [
  "all", "succeeded", "failed", "refunded", "pending",
] as const;

export const FAILURE = [
  "all", "expired_card", "insufficient_funds", "gateway_timeout",
  "fraud_suspected", "invalid_cvc",
] as const;

export const PERIOD = [
  "all", "this_month", "last_month", "last_7_days",
] as const;

export type StockFilter = (typeof STOCK)[number];
export type OrderFilter = (typeof ORDER)[number];
export type PaymentFilter = (typeof PAYMENT)[number];
export type FailureFilter = (typeof FAILURE)[number];
export type ReportPeriod = (typeof PERIOD)[number];