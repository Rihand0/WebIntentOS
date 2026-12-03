import "dotenv/config";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { products, orders, payments } from "../src/lib/db/schema";
import { productFixtures } from "./product-fixtures";
import { orderFixtures } from "./order-fixtures";
import { paymentFixtures } from "./payment-fixtures";

async function main() {
  const url = process.env.DATABASE_URL_DIRECT;
  if (!url) throw new Error("DATABASE_URL_DIRECT is missing");

  const pool = new Pool({
    connectionString: url, max: 1,
    connectionTimeoutMillis: 10_000,
  });
  const db = drizzle({ client: pool });

  try {
    await db.transaction(async (tx) => {
      await tx.insert(products).values(productFixtures)
        .onConflictDoNothing({ target: products.id });
      await tx.insert(orders).values(orderFixtures)
        .onConflictDoNothing({ target: orders.id });
      await tx.insert(payments).values(paymentFixtures)
        .onConflictDoNothing({ target: payments.id });
    });
    console.log("Seed transaction committed.");
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error("Seed failed. Check DB configuration and schema.");
  process.exitCode = 1;
});