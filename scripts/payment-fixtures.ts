import type { payments } from "../src/lib/db/schema";
import { orderFixtures } from "./order-fixtures";

type PaymentInsert = typeof payments.$inferInsert;

const failures: Record<string, [string, string, string]> = {
  "ORD-5002": ["expired_card", "Card expired",
    "Request an updated payment method."],
  "ORD-5003": ["insufficient_funds", "Insufficient funds",
    "Ask the customer to fund the account or use another method."],
  "ORD-5004": ["gateway_timeout", "Gateway timed out",
    "Check gateway health before retrying."],
  "ORD-5007": ["fraud_suspected", "Risk checks blocked payment",
    "Require additional customer verification."],
  "ORD-5009": ["invalid_cvc", "Security code did not match",
    "Request corrected payment details; do not store CVC."],
};

export const paymentFixtures: PaymentInsert[] =
  orderFixtures.map((order, i) => {
    const failure = failures[order.id];
    const id = `PAY-${1001 + i}`;
    return {
      id, orderId: order.id,
      customerName: order.customerName,
      amountCents: order.totalCents,
      currency: "USD",
      method: "Simulated card",
      cardLast4: "4242",
      status: failure ? "failed" : "succeeded",
      failureCode: failure?.[0] ?? null,
      failureReason: failure?.[1] ?? null,
      failureDiagnosis: failure?.[2] ?? null,
      gatewayTxnId: `SIM-${id}`,
      retryCount: 0,
      createdAt: order.createdAt,
    };
  });