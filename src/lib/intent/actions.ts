import "server-only";
import {
  and, count, desc, eq, gte, ilike, inArray, lt, or, sum,
} from "drizzle-orm";
import { getDb } from "@/lib/db";
import { orders, payments, products } from "@/lib/db/schema";
import type { Result, Step } from "./contracts";
import { catalog, IntentError } from "./contracts";

export type Tx = Parameters<
  Parameters<ReturnType<typeof getDb>["transaction"]>[0]
>[0];

const productFields = {
  id: products.id, name: products.name, category: products.category,
  priceCents: products.priceCents, feeRateBps: products.feeRateBps,
  settlementHours: products.settlementHours, uptimeSla: products.uptimeSla,
  currencies: products.supportedCurrencies, stock: products.stockStatus,
  fraudProtection: products.fraudProtectionTier,
};

export async function executeStep(tx: Tx, step: Step): Promise<Result> {
  const title = catalog[step.action].title;
  switch (step.action) {
    case "overview.get": {
      const [p] = await tx.select({ total: count() }).from(products);
      const [o] = await tx.select({ total: count() }).from(orders);
      const [s] = await tx.select({ total: count() }).from(payments);
      const [f] = await tx.select({ total: count() }).from(payments)
        .where(eq(payments.status, "failed"));
      return { title, rows: [{ products: p.total, orders: o.total,
        payments: s.total, failedPayments: f.total }] };
    }
    case "products.search": {
      const query = step.args.query;
      // Literal substring: escape SQL LIKE wildcards, still parameterized.
      const like = query ? "%" + query.replace(/[\\%_]/g, "\\$&") + "%" : null;
      const rows = await tx.select(productFields).from(products)
        .where(like ? or(ilike(products.name, like),
          ilike(products.category, like), ilike(products.id, like),
          ilike(products.sku, like)) : undefined)
        .orderBy(products.id).limit(step.args.limit);
      return { title, rows, href: "/products" +
        (query ? "?q=" + encodeURIComponent(query) : "") };
    }
    case "products.compare": {
      const rows = await tx.select(productFields).from(products)
        .where(inArray(products.id, step.args.ids)).orderBy(products.id);
      if (rows.length !== step.args.ids.length)
        throw new IntentError(422, "One or more product IDs do not exist.");
     return { title, rows };
    }
    case "orders.search": {
      const rows = await tx.select({
        id: orders.id, productId: orders.productId,
        quantity: orders.quantity, totalCents: orders.totalCents,
        currency: orders.currency, status: orders.status,
      }).from(orders).where(step.args.status ?
        eq(orders.status, step.args.status) : undefined)
        .orderBy(desc(orders.createdAt), orders.id).limit(step.args.limit);
      return { title, rows, href: "/orders" +
        (step.args.status ? "?status=" + step.args.status : "") };
    }
    case "payments.search": {
      const rows = await tx.select({
        id: payments.id, orderId: payments.orderId,
        amountCents: payments.amountCents, currency: payments.currency,
        status: payments.status, failureCode: payments.failureCode,
        retryCount: payments.retryCount,
      }).from(payments).where(step.args.status ?
        eq(payments.status, step.args.status) : undefined)
        .orderBy(desc(payments.createdAt), payments.id).limit(step.args.limit);
      return { title, rows, href: "/payments" +
        (step.args.status ? "?status=" + step.args.status : "") };
    }
    case "workspace.navigate": {
      const page = step.args.page;
      return { title, rows: [], href: page === "overview" ? "/" : "/" + page };
    }
    case "payments.detail": {
      const [p] = await tx.select({
        id: payments.id, orderId: payments.orderId,
        amountCents: payments.amountCents, currency: payments.currency,
        status: payments.status, failureCode: payments.failureCode,
        retryCount: payments.retryCount, createdAt: payments.createdAt,
      }).from(payments).where(eq(payments.id, step.args.id));
      if (!p) throw new IntentError(404, "Payment not found.");
      return { title, rows: [{ ...p, createdAt: p.createdAt.toISOString() }],
        href: "/payments/" + p.id };
    }
    case "payments.diagnose": {
      const [p] = await tx.select({
        id: payments.id, status: payments.status,
        failureCode: payments.failureCode,
        failureReason: payments.failureReason,
        diagnosis: payments.failureDiagnosis,
        retryCount: payments.retryCount,
        method: payments.method, gatewayTxnId: payments.gatewayTxnId,
      }).from(payments).where(eq(payments.id, step.args.id));
      if (!p) throw new IntentError(404, "Payment not found.");
      const { method, gatewayTxnId, ...detail } = p;
      return { title, rows: [{ ...detail,
        retryCandidate: p.status === "failed" && p.failureCode === "gateway_timeout"
          && p.retryCount < 3 && method === "Simulated card"
          && gatewayTxnId === "SIM-" + p.id }] };
    }
    case "reports.generate": {
      const end = new Date();
      const start = new Date(end.getTime() - step.args.days * 86_400_000);
      const groups = await tx.select({ status: payments.status,
        transactions: count(), cents: sum(payments.amountCents) })
        .from(payments).where(and(gte(payments.createdAt, start),
          lt(payments.createdAt, end))).groupBy(payments.status);
      const statuses = ["succeeded", "failed", "refunded", "pending"] as const;
      const rows = statuses.map(status => {
        const g = groups.find(group => group.status === status);
        return {
          status, transactions: g?.transactions ?? 0,
          amountCents: Number(g?.cents ?? 0), currency: "USD",
          fromUtc: start.toISOString(), toUtc: end.toISOString(),
        };
      });
      if (rows.some(r => !Number.isSafeInteger(r.amountCents)))
        throw new IntentError(422, "Report amount exceeds safe integer range.");
      return { title: title + " · last " + step.args.days + " days", rows };
    }
    case "payments.retry":
    case "payments.refund":
      return changePayment(tx, step);
  }
}

async function changePayment(tx: Tx, step: Extract<Step, {
  action: "payments.retry" | "payments.refund";
}>): Promise<Result> {
  const [p] = await tx.select().from(payments)
    .where(eq(payments.id, step.args.id)).for("update");
  if (!p) throw new IntentError(404, "Payment not found.");
  if (p.method !== "Simulated card" ||
    p.gatewayTxnId !== "SIM-" + p.id) {
    throw new IntentError(409, "Only seeded simulated payments can change.");
  }
  const [order] = await tx.select().from(orders)
    .where(eq(orders.id, p.orderId)).for("update");
  const [related] = await tx.select({ total: count() }).from(payments)
    .where(eq(payments.orderId, p.orderId));
  if (!order || related.total !== 1 ||
    order.totalCents !== p.amountCents || order.currency !== p.currency) {
    throw new IntentError(409, "Order/payment consistency check failed.");
  }
  if (step.action === "payments.retry") {
    if (p.status !== "failed" || order.status !== "failed" ||
      p.failureCode !== "gateway_timeout" || p.retryCount >= 3) {
      throw new IntentError(409, "Not an eligible transient payment failure.");
    }
    await tx.update(payments).set({
         status: "succeeded", retryCount: p.retryCount + 1,
      failureCode: null, failureReason: null, failureDiagnosis: null,
    }).where(eq(payments.id, p.id));
    await tx.update(orders).set({ status: "paid" })
      .where(eq(orders.id, order.id));
    return { title: "Simulated retry succeeded", rows: [{
      paymentId: p.id, orderId: order.id, status: "succeeded",
      retryCount: p.retryCount + 1, amountCents: p.amountCents,
      currency: p.currency,
    }] };
  }
  if (p.status !== "succeeded" || order.status !== "paid") {
    throw new IntentError(409, "Only a succeeded, paid payment can be refunded.");
  }
  const refundedAt = new Date();
  await tx.update(payments).set({ status: "refunded", refundedAt,
    refundReason: step.args.reason }).where(eq(payments.id, p.id));
  await tx.update(orders).set({ status: "refunded" })
    .where(eq(orders.id, order.id));
  return { title: "Simulated full refund completed", rows: [{
    paymentId: p.id, orderId: order.id, status: "refunded",
    amountCents: p.amountCents, currency: p.currency,
    reason: step.args.reason, refundedAt: refundedAt.toISOString(),
  }] };
}


