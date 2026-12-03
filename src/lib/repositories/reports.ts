import "server-only";
import { and, count, eq, gte, lt, sum } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { orders, payments, products } from "@/lib/db/schema";
import { periodWindow } from "@/lib/dashboard/period";
import type { ReportPeriod } from "@/lib/dashboard/options";

export async function getReport(period: ReportPeriod) {
  const db = getDb();
  const { start, end } = periodWindow(period);
  const paymentWhere = and(
    start ? gte(payments.createdAt, start) : undefined,
    end ? lt(payments.createdAt, end) : undefined,
  );
  const orderWhere = and(
    start ? gte(orders.createdAt, start) : undefined,
    end ? lt(orders.createdAt, end) : undefined,
  );

  const [groups, [orderCount], failures] = await Promise.all([
    db.select({ status: payments.status,
      total: count(), cents: sum(payments.amountCents) })
      .from(payments).where(paymentWhere).groupBy(payments.status),
    db.select({ total: count() }).from(orders).where(orderWhere),
    db.select({ code: payments.failureCode, total: count() })
      .from(payments).where(and(paymentWhere, eq(payments.status, "failed")))
      .groupBy(payments.failureCode),
  ]);

  const counts = { succeeded: 0, failed: 0, refunded: 0, pending: 0 };
  let capturedCents = 0;
  let refundedCents = 0;
  for (const group of groups) {
    counts[group.status] = group.total;
    const cents = Number(group.cents ?? 0);
    if (!Number.isSafeInteger(cents)) throw new Error("Unsafe total");
    if (group.status === "succeeded") capturedCents = cents;
    if (group.status === "refunded") refundedCents = cents;
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { counts, total, orders: orderCount.total,
    capturedCents, refundedCents, failures };
}

export async function getOverview() {
  const [report, [productCount]] = await Promise.all([
    getReport("all"),
    getDb().select({ total: count() }).from(products),
  ]);
  return { ...report, products: productCount.total };
}