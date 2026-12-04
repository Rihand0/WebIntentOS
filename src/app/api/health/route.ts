import { connection, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

export async function GET() {
  await connection();
  try {
    await getDb().execute(sql`SELECT 1`);
    return NextResponse.json({
      ok: true, database: "connected",
    });
  } catch {
    return NextResponse.json(
      { ok: false, database: "unavailable" },
      { status: 503 }
    );
  }
}