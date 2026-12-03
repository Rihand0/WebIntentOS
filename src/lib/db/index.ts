import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as typeof globalThis & {
  webIntentPool?: Pool;
};

export function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing");

  if (!globalForDb.webIntentPool) {
    const pool = new Pool({
      connectionString: url,
      max: 5,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
    });
    pool.on("error", () => {
      console.error("Idle database connection error");
    });
    globalForDb.webIntentPool = pool;
  }

  return drizzle({ client: globalForDb.webIntentPool, schema });
}