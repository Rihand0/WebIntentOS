import { NextResponse, connection } from "next/server";
import { count, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { products, orders, payments } from "@/lib/db/schema";

export async function GET() {
  await connection();

  try {
    const db = getDb();

    await db.execute(sql`SELECT 1`);

    const result = {
      ok: true,
      database: "connected",
    };

    if (process.env.NODE_ENV !== "development") {
      return NextResponse.json(result);
    }

    const [[p], [o], [pay]] = await Promise.all([
      db.select({ count: count() }).from(products),
      db.select({ count: count() }).from(orders),
      db.select({ count: count() }).from(payments),
    ]);

    return NextResponse.json({
      ...result,
      counts: {
        products: p.count,
        orders: o.count,
        payments: pay.count,
      },
    });

  } catch {
    return NextResponse.json(
      { ok: false, database: "unavailable" },
      { status: 503 }
    );
  }
}