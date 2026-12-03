import { sql } from "drizzle-orm";
import {
  check, index, integer, pgEnum, pgTable,
  text, timestamp,
} from "drizzle-orm/pg-core";
import { products } from "./products";

export const orderStatus = pgEnum("order_status", [
  "paid", "pending", "failed", "refunded", "processing",
]);

export const orders = pgTable("orders", {
  id: text("id").primaryKey(),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email").notNull(),
  productId: text("product_id").notNull()
    .references(() => products.id),
  quantity: integer("quantity").notNull(),
  totalCents: integer("total_cents").notNull(),
  currency: text("currency").notNull().default("USD"),
  status: orderStatus("status").notNull(),
  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).notNull().defaultNow(),
}, (t) => [
  check("order_quantity_positive", sql`${t.quantity} > 0`),
  check("order_total_nonnegative", sql`${t.totalCents} >= 0`),
  check("order_currency_usd", sql`${t.currency} = 'USD'`),
  index("orders_product_idx").on(t.productId),
  index("orders_status_created_idx").on(t.status, t.createdAt),
  index("orders_created_idx").on(t.createdAt),
]);