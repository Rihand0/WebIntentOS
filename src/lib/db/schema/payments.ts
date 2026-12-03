import { sql } from "drizzle-orm";
import {
  check, index, integer, pgEnum, pgTable,
  text, timestamp,
} from "drizzle-orm/pg-core";
import { orders } from "./orders";

export const paymentStatus = pgEnum("payment_status", [
  "succeeded", "failed", "refunded", "pending",
]);

export const payments = pgTable("payments", {
  id: text("id").primaryKey(),
  orderId: text("order_id").notNull()
    .references(() => orders.id),
  customerName: text("customer_name").notNull(),
  amountCents: integer("amount_cents").notNull(),
  currency: text("currency").notNull().default("USD"),
  method: text("method").notNull(),
  cardLast4: text("card_last4"),
  status: paymentStatus("status").notNull(),
  failureCode: text("failure_code"),
  failureReason: text("failure_reason"),
  failureDiagnosis: text("failure_diagnosis"),
  gatewayTxnId: text("gateway_txn_id").notNull().unique(),
  retryCount: integer("retry_count").notNull().default(0),
  refundedAt: timestamp("refunded_at", { withTimezone: true }),
  refundReason: text("refund_reason"),
  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).notNull().defaultNow(),
}, (t) => [
  check("payment_amount_nonnegative", sql`${t.amountCents} >= 0`),
  check("payment_retry_nonnegative", sql`${t.retryCount} >= 0`),
  check("payment_currency_usd", sql`${t.currency} = 'USD'`),
  check("payment_last4_format",
    sql`${t.cardLast4} IS NULL OR ${t.cardLast4} ~ '^[0-9]{4}$'`),
  index("payments_order_idx").on(t.orderId),
  index("payments_status_created_idx").on(t.status, t.createdAt),
  index("payments_created_idx").on(t.createdAt),
  index("payments_failure_idx").on(t.failureCode),
]);