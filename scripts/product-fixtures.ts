import type { products } from "../src/lib/db/schema";

type ProductInsert = typeof products.$inferInsert;

const rows = [
  ["PROD-101", "GW-CORE-01", "NovaPay Gateway Core",
    "Payment Gateway", 4900, 290, 48, "99.95%",
    "USD, EUR, GBP", "Standard", "in_stock",
    "Core payment processing for online merchants."],
  ["PROD-102", "GW-PRO-02", "NovaPay Gateway Pro",
    "Payment Gateway", 14900, 240, 24, "99.99%",
    "USD, EUR, GBP, CAD", "Adaptive Radar", "in_stock",
    "Next-day settlement and adaptive fraud scoring."],
  ["PROD-103", "GW-ENT-03", "NovaPay Enterprise Mesh",
    "Payment Gateway", 49900, 195, 4, "99.999%",
    "135+ currencies", "Dedicated Risk Ops", "in_stock",
    "Multi-acquirer routing and chargeback protection."],
  ["PROD-104", "POS-TERM-04", "TapLink Smart Terminal",
    "POS Hardware", 29900, 260, 24, "99.98%",
    "USD, EUR, GBP", "EMV", "limited",
    "Contactless countertop payment terminal."],
  ["PROD-105", "RISK-SHIELD-05", "Sentinel Fraud Shield",
    "Risk & Compliance", 19900, 45, 12, "99.99%",
    "All currencies", "Behavioral Biometrics", "in_stock",
    "Real-time fraud and transaction risk scoring."],
  ["PROD-106", "TREASURY-06", "InstantPayout Treasury",
    "Treasury & Payouts", 24900, 75, 1, "99.99%",
    "USD, EUR, GBP", "KYB Screening", "waitlist",
    "Fast payouts and automated reconciliation."],
] as const;

export const productFixtures: ProductInsert[] = rows.map(
  ([id, sku, name, category, priceCents, feeRateBps,
    settlementHours, uptimeSla, supportedCurrencies,
    fraudProtectionTier, stockStatus, description]) => ({
    id, sku, name, category, priceCents, feeRateBps,
    settlementHours, uptimeSla, supportedCurrencies,
    fraudProtectionTier, stockStatus, description,
  })
);