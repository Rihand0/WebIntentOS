import "server-only";
import { requirePermission } from "@/lib/auth/access";
import { and, asc, count, eq, ilike, inArray, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { products } from "@/lib/db/schema";
import type { StockFilter } from "@/lib/dashboard/options";
import { likePattern, pageInfo } from "@/lib/dashboard/query";

export async function listProducts(
  q: string, stock: StockFilter, requested: number
) {
  await requirePermission("products.read");
  const db = getDb();
  const size = 10;
  const pattern = likePattern(q);
  const where = and(
    q ? or(ilike(products.name, pattern),
      ilike(products.sku, pattern), ilike(products.id, pattern),
      ilike(products.category, pattern)) : undefined,
    stock === "all" ? undefined : eq(products.stockStatus, stock),
  );

  const [result] = await db.select({ total: count() })
    .from(products).where(where);
  const info = pageInfo(result.total, requested, size);
  const rows = await db.select().from(products).where(where)
    .orderBy(asc(products.id)).limit(size).offset(info.offset);

  return { rows, ...info };
}

export async function compareProducts(ids: string[]) {
  await requirePermission("products.read");
  const selected = [...new Set(ids)].slice(0, 3);
  if (selected.length < 2) return [];
  return getDb().select().from(products)
    .where(inArray(products.id, selected))
    .orderBy(asc(products.id));
}