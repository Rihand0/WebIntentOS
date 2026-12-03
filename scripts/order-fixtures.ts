import type { orders } from "../src/lib/db/schema";
import { productFixtures } from "./product-fixtures";

type OrderInsert = typeof orders.$inferInsert;

function lastMonth(day: number): Date {
  const now = new Date();
  return new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth() - 1, day, 12
  ));
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86_400_000);
}

const rows = [
  ["ORD-5001", "PROD-102", 2, "paid", lastMonth(3)],
  ["ORD-5002", "PROD-104", 3, "failed", lastMonth(7)],
  ["ORD-5003", "PROD-103", 1, "failed", lastMonth(11)],
  ["ORD-5004", "PROD-105", 2, "failed", lastMonth(15)],
  ["ORD-5005", "PROD-102", 4, "paid", lastMonth(19)],
  ["ORD-5006", "PROD-101", 5, "paid", lastMonth(24)],
  ["ORD-5007", "PROD-106", 1, "failed", daysAgo(4)],
  ["ORD-5008", "PROD-104", 2, "paid", daysAgo(2)],
  ["ORD-5009", "PROD-101", 3, "failed", daysAgo(1)],
  ["ORD-5010", "PROD-103", 1, "paid", daysAgo(1)],
] as const;

export const orderFixtures: OrderInsert[] = rows.map(
  ([id, productId, quantity, status, createdAt], i) => {
    const product = productFixtures.find(
      (p) => p.id === productId
    );
    if (!product) throw new Error("Unknown product fixture");
    return {
      id, productId, quantity, status, createdAt,
      customerName: `Demo Customer ${i + 1}`,
      customerEmail: `customer${i + 1}@example.com`,
      totalCents: product.priceCents * quantity,
      currency: "USD",
    };
  }
);