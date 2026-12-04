import "server-only";
import { requirePermission } from "@/lib/auth/access";
import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { orders, payments } from "@/lib/db/schema";
import type {
  FailureFilter, PaymentFilter,
} from "@/lib/dashboard/options";
import { likePattern, pageInfo } from "@/lib/dashboard/query";

export async function listPayments(
  q: string, status: PaymentFilter,
  failure: FailureFilter, requested: number
) {
  await requirePermission("payments.read");
  const db = getDb();
  const size = 5;
  const pattern = likePattern(q);
  const where = and(
    q ? or(ilike(payments.id, pattern),
      ilike(payments.orderId, pattern),
      ilike(payments.customerName, pattern)) : undefined,
    status === "all" ? undefined : eq(payments.status, status),
    failure === "all" ? undefined : eq(payments.failureCode, failure),
  );

  const [result] = await db.select({ total: count() })
    .from(payments).where(where);
  const info = pageInfo(result.total, requested, size);
  const rows = await db.select().from(payments).where(where)
    .orderBy(desc(payments.createdAt), desc(payments.id))
    .limit(size).offset(info.offset);

  return { rows, ...info };
}

export async function getPaymentDetail(id: string) {
  await requirePermission("payments.read");
  const [row] = await getDb().select({
    payment: payments, order: orders,
  }).from(payments)
    .innerJoin(orders, eq(payments.orderId, orders.id))
    .where(eq(payments.id, id)).limit(1);

  return row ?? null;
}