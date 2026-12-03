import { sql } from "drizzle-orm";
import {
  check, integer, pgEnum, pgTable, text,
} from "drizzle-orm/pg-core";

export const stockStatus = pgEnum("stock_status", [
  "in_stock", "limited", "waitlist",
]);

export const products = pgTable("products", {
  id: text("id").primaryKey(),
  sku: text("sku").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  priceCents: integer("price_cents").notNull(),
  feeRateBps: integer("fee_rate_bps").notNull(),
  settlementHours: integer("settlement_hours").notNull(),
  uptimeSla: text("uptime_sla").notNull(),
  supportedCurrencies: text("supported_currencies").notNull(),
  fraudProtectionTier: text("fraud_protection_tier").notNull(),
  stockStatus: stockStatus("stock_status").notNull(),
  description: text("description").notNull(),
}, (t) => [
  check("product_price_nonnegative",
    sql`${t.priceCents} >= 0`),
  check("product_fee_nonnegative",
    sql`${t.feeRateBps} >= 0`),
  check("product_settlement_nonnegative",
    sql`${t.settlementHours} >= 0`),
]);