import "server-only";
import { requirePermission } from "@/lib/auth/access";
import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { orders, products } from "@/lib/db/schema";
import type { OrderFilter } from "@/lib/dashboard/options";
import { likePattern, pageInfo } from "@/lib/dashboard/query";

export async function listOrders(
  q: string, status: OrderFilter, requested: number
) {
  await requirePermission("orders.read");
  const db = getDb();
  const size = 5;
  const pattern = likePattern(q);
  const where = and(
    q ? or(ilike(orders.id, pattern),
      ilike(orders.customerName, pattern),
      ilike(products.name, pattern)) : undefined,
    status === "all" ? undefined : eq(orders.status, status),
  );

  const [result] = await db.select({ total: count() })
    .from(orders).innerJoin(products, eq(orders.productId, products.id))
    .where(where);

  const info = pageInfo(result.total, requested, size);

  const rows = await db.select({
    order: orders, productName: products.name,
  }).from(orders)
    .innerJoin(products, eq(orders.productId, products.id))
    .where(where).orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(size).offset(info.offset);

  return { rows, ...info };
}