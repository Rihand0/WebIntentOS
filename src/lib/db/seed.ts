import type Database from 'better-sqlite3';

function isoDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString();
}

function isoLastMonthDay(dayOfMonth: number): string {
  const now = new Date();
  const year = now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
  const month = now.getUTCMonth() === 0 ? 11 : now.getUTCMonth() - 1;
  const clampedDay = Math.min(dayOfMonth, 28);
  const d = new Date(Date.UTC(year, month, clampedDay, 14, 22, 0));
  return d.toISOString();
}

function isoThisMonthDay(dayOfMonth: number): string {
  const now = new Date();
  const clampedDay = Math.min(dayOfMonth, Math.max(1, now.getUTCDate()));
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), clampedDay, 10, 15, 0));
  return d.toISOString();
}

export function seedDatabase(db: Database.Database): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const insertProduct = db.prepare(`
    INSERT INTO products (
      id, sku, name, category, price_cents, fee_rate_bps, settlement_hours,
      uptime_sla, supported_currencies, fraud_protection_tier, stock_status, description
    ) VALUES (
      @id, @sku, @name, @category, @price_cents, @fee_rate_bps, @settlement_hours,
      @uptime_sla, @supported_currencies, @fraud_protection_tier, @stock_status, @description
    )
  `);

  const products = [
    {
      id: 'PROD-101',
      sku: 'GW-CORE-01',
      name: 'NovaPay Gateway Core',
      category: 'Payment Gateway',
      price_cents: 4900,
      fee_rate_bps: 290,
      settlement_hours: 48,
      uptime_sla: '99.95%',
      supported_currencies: 'USD, EUR, GBP',
      fraud_protection_tier: 'Standard Rule Engine',
      stock_status: 'in_stock',
      description: 'Core card and ACH processing gateway for growing online merchants.',
    },
    {
      id: 'PROD-102',
      sku: 'GW-PRO-02',
      name: 'NovaPay Gateway Pro',
      category: 'Payment Gateway',
      price_cents: 14900,
      fee_rate_bps: 240,
      settlement_hours: 24,
      uptime_sla: '99.99%',
      supported_currencies: 'USD, EUR, GBP, CAD, AUD, JPY',
      fraud_protection_tier: 'ML Adaptive Radar',
      stock_status: 'in_stock',
      description: 'High-throughput multi-currency gateway with next-day settlement and adaptive fraud scoring.',
    },
    {
      id: 'PROD-103',
      sku: 'GW-ENT-03',
      name: 'NovaPay Enterprise Mesh',
      category: 'Payment Gateway',
      price_cents: 49900,
      fee_rate_bps: 195,
      settlement_hours: 4,
      uptime_sla: '99.999%',
      supported_currencies: '135+ Global Currencies',
      fraud_protection_tier: 'Dedicated Risk Ops + 3DS2',
      stock_status: 'in_stock',
      description: 'Multi-acquirer smart routing with instant payout rails and custom chargeback shield.',
    },
    {
      id: 'PROD-104',
      sku: 'POS-TERM-04',
      name: 'TapLink Smart Terminal',
      category: 'POS Hardware',
      price_cents: 29900,
      fee_rate_bps: 260,
      settlement_hours: 24,
      uptime_sla: '99.98%',
      supported_currencies: 'USD, EUR, GBP, CAD',
      fraud_protection_tier: 'EMV + P2PE Hardware',
      stock_status: 'limited',
      description: 'Wireless countertop NFC/EMV terminal with offline queue resilience.',
    },
    {
      id: 'PROD-105',
      sku: 'RISK-SHIELD-05',
      name: 'Sentinel Fraud Shield',
      category: 'Risk & Compliance',
      price_cents: 19900,
      fee_rate_bps: 45,
      settlement_hours: 12,
      uptime_sla: '99.99%',
      supported_currencies: 'All Currencies',
      fraud_protection_tier: 'Behavioral Biometrics + Chargeback Guarantee',
      stock_status: 'in_stock',
      description: 'Real-time transaction scoring, velocity checks, and automated dispute evidence.',
    },
    {
      id: 'PROD-106',
      sku: 'TREASURY-06',
      name: 'InstantPayout Treasury',
      category: 'Treasury & Payouts',
      price_cents: 24900,
      fee_rate_bps: 75,
      settlement_hours: 1,
      uptime_sla: '99.99%',
      supported_currencies: 'USD, EUR, GBP, SGD',
      fraud_protection_tier: 'KYB + Sanctions Screening',
      stock_status: 'waitlist',
      description: 'Sub-hour FedNow / SEPA Instant disbursements and automated ledger reconciliation.',
    },
  ];

  const insertOrder = db.prepare(`
    INSERT INTO orders (id, customer_name, customer_email, product_id, quantity, total_cents, status, created_at)
    VALUES (@id, @customer_name, @customer_email, @product_id, @quantity, @total_cents, @status, @created_at)
  `);

  const orders = [
    {
      id: 'ORD-5001',
      customer_name: 'Acme Cloud Inc.',
      customer_email: 'billing@acmecloud.io',
      product_id: 'PROD-102',
      quantity: 2,
      total_cents: 29800,
      status: 'paid',
      created_at: isoLastMonthDay(3),
    },
    {
      id: 'ORD-5002',
      customer_name: 'Beacon Retail Group',
      customer_email: 'ap@beaconretail.com',
      product_id: 'PROD-104',
      quantity: 3,
      total_cents: 89700,
      status: 'failed',
      created_at: isoLastMonthDay(7),
    },
    {
      id: 'ORD-5003',
      customer_name: 'Kite Logistics',
      customer_email: 'finance@kitelogistics.co',
      product_id: 'PROD-103',
      quantity: 1,
      total_cents: 49900,
      status: 'failed',
      created_at: isoLastMonthDay(11),
    },
    {
      id: 'ORD-5004',
      customer_name: 'Lumina Health',
      customer_email: 'ops@luminahealth.org',
      product_id: 'PROD-105',
      quantity: 2,
      total_cents: 39800,
      status: 'failed',
      created_at: isoLastMonthDay(15),
    },
    {
      id: 'ORD-5005',
      customer_name: 'Vertex Commerce',
      customer_email: 'payments@vertexcommerce.com',
      product_id: 'PROD-102',
      quantity: 4,
      total_cents: 59600,
      status: 'paid',
      created_at: isoLastMonthDay(19),
    },
    {
      id: 'ORD-5006',
      customer_name: 'Northstar Media',
      customer_email: 'accounts@northstarmedia.tv',
      product_id: 'PROD-101',
      quantity: 5,
      total_cents: 24500,
      status: 'paid',
      created_at: isoLastMonthDay(24),
    },
    {
      id: 'ORD-5007',
      customer_name: 'Solaris Bio',
      customer_email: 'treasury@solarisbio.com',
      product_id: 'PROD-106',
      quantity: 1,
      total_cents: 24900,
      status: 'failed',
      created_at: isoDaysAgo(4),
    },
    {
      id: 'ORD-5008',
      customer_name: 'Driftwood Hospitality',
      customer_email: 'gm@driftwoodhotels.com',
      product_id: 'PROD-104',
      quantity: 2,
      total_cents: 59800,
      status: 'paid',
      created_at: isoDaysAgo(2),
    },
    {
      id: 'ORD-5009',
      customer_name: 'Pulse Fitness Labs',
      customer_email: 'billing@pulsefitness.app',
      product_id: 'PROD-101',
      quantity: 3,
      total_cents: 14700,
      status: 'failed',
      created_at: isoThisMonthDay(1),
    },
    {
      id: 'ORD-5010',
      customer_name: 'Aether Robotics',
      customer_email: 'finance@aetherrobotics.ai',
      product_id: 'PROD-103',
      quantity: 1,
      total_cents: 49900,
      status: 'paid',
      created_at: isoDaysAgo(1),
    },
  ];

  const insertPayment = db.prepare(`
    INSERT INTO payments (
      id, order_id, customer_name, amount_cents, currency, method, card_last4,
      status, failure_code, failure_reason, failure_diagnosis, gateway_txn_id,
      retry_count, refunded_at, refund_reason, created_at
    ) VALUES (
      @id, @order_id, @customer_name, @amount_cents, @currency, @method, @card_last4,
      @status, @failure_code, @failure_reason, @failure_diagnosis, @gateway_txn_id,
      @retry_count, @refunded_at, @refund_reason, @created_at
    )
  `);

  const payments = [
    {
      id: 'PAY-1001',
      order_id: 'ORD-5001',
      customer_name: 'Acme Cloud Inc.',
      amount_cents: 29800,
      currency: 'USD',
      method: 'Visa Corporate',
      card_last4: '4242',
      status: 'succeeded',
      failure_code: null,
      failure_reason: null,
      failure_diagnosis: null,
      gateway_txn_id: 'gtx_91a01c4b',
      retry_count: 0,
      refunded_at: null,
      refund_reason: null,
      created_at: isoLastMonthDay(3),
    },
    {
      id: 'PAY-1002',
      order_id: 'ORD-5002',
      customer_name: 'Beacon Retail Group',
      amount_cents: 89700,
      currency: 'USD',
      method: 'Mastercard Business',
      card_last4: '8819',
      status: 'failed',
      failure_code: 'expired_card',
      failure_reason: 'The card expiration date (09/25) has passed.',
      failure_diagnosis:
        'Issuer returned ISO 8583 code 54 (Expired Card). Automated retry will continue to fail; request updated payment method from customer.',
      gateway_txn_id: 'gtx_91a02d8e',
      retry_count: 1,
      refunded_at: null,
      refund_reason: null,
      created_at: isoLastMonthDay(7),
    },
    {
      id: 'PAY-1003',
      order_id: 'ORD-5003',
      customer_name: 'Kite Logistics',
      amount_cents: 49900,
      currency: 'USD',
      method: 'Visa Commercial',
      card_last4: '1044',
      status: 'failed',
      failure_code: 'insufficient_funds',
      failure_reason: 'Issuing bank declined the charge due to insufficient funds.',
      failure_diagnosis:
        'Issuer returned decline code 51 (Insufficient Funds) on Visa ****1044 during capture. Recommend contacting finance@kitelogistics.co or switching to ACH settlement before retrying.',
      gateway_txn_id: 'gtx_91a03f11',
      retry_count: 0,
      refunded_at: null,
      refund_reason: null,
      created_at: isoLastMonthDay(11),
    },
    {
      id: 'PAY-1004',
      order_id: 'ORD-5004',
      customer_name: 'Lumina Health',
      amount_cents: 39800,
      currency: 'USD',
      method: 'ACH Direct Debit',
      card_last4: '6701',
      status: 'failed',
      failure_code: 'gateway_timeout',
      failure_reason: 'Upstream acquirer timed out after 15,000ms awaiting settlement ACK.',
      failure_diagnosis:
        'Transient upstream acquirer latency spike (HTTP 504). Safe for an admin to trigger a manual payment retry once the acquirer status is healthy.',
      gateway_txn_id: 'gtx_91a04a20',
      retry_count: 0,
      refunded_at: null,
      refund_reason: null,
      created_at: isoLastMonthDay(15),
    },
    {
      id: 'PAY-1005',
      order_id: 'ORD-5005',
      customer_name: 'Vertex Commerce',
      amount_cents: 59600,
      currency: 'USD',
      method: 'Visa Corporate',
      card_last4: '5510',
      status: 'succeeded',
      failure_code: null,
      failure_reason: null,
      failure_diagnosis: null,
      gateway_txn_id: 'gtx_91a05b32',
      retry_count: 0,
      refunded_at: null,
      refund_reason: null,
      created_at: isoLastMonthDay(19),
    },
    {
      id: 'PAY-1006',
      order_id: 'ORD-5006',
      customer_name: 'Northstar Media',
      amount_cents: 24500,
      currency: 'USD',
      method: 'Amex Corporate',
      card_last4: '3009',
      status: 'succeeded',
      failure_code: null,
      failure_reason: null,
      failure_diagnosis: null,
      gateway_txn_id: 'gtx_91a06c44',
      retry_count: 0,
      refunded_at: null,
      refund_reason: null,
      created_at: isoLastMonthDay(24),
    },
    {
      id: 'PAY-1007',
      order_id: 'ORD-5007',
      customer_name: 'Solaris Bio',
      amount_cents: 24900,
      currency: 'EUR',
      method: 'Mastercard Debit',
      card_last4: '7721',
      status: 'failed',
      failure_code: 'fraud_suspected',
      failure_reason: 'Blocked by 3DS2 velocity & geolocation risk rule (score 89/100).',
      failure_diagnosis:
        'Sentinel Risk Engine flagged mismatched IP country and 4 rapid attempts within 2 minutes. Requires customer 3DS2 challenge verification before re-attempt.',
      gateway_txn_id: 'gtx_91a07d55',
      retry_count: 0,
      refunded_at: null,
      refund_reason: null,
      created_at: isoDaysAgo(4),
    },
    {
      id: 'PAY-1008',
      order_id: 'ORD-5008',
      customer_name: 'Driftwood Hospitality',
      amount_cents: 59800,
      currency: 'USD',
      method: 'Visa Business',
      card_last4: '9012',
      status: 'succeeded',
      failure_code: null,
      failure_reason: null,
      failure_diagnosis: null,
      gateway_txn_id: 'gtx_91a08e66',
      retry_count: 0,
      refunded_at: null,
      refund_reason: null,
      created_at: isoDaysAgo(2),
    },
    {
      id: 'PAY-1009',
      order_id: 'ORD-5009',
      customer_name: 'Pulse Fitness Labs',
      amount_cents: 14700,
      currency: 'USD',
      method: 'Visa Debit',
      card_last4: '2208',
      status: 'failed',
      failure_code: 'invalid_cvc',
      failure_reason: 'Card security code (CVC) verification failed at issuer.',
      failure_diagnosis:
        'Issuer returned CVC mismatch (N7). Do not retry with stored token; customer must re-enter card security code.',
      gateway_txn_id: 'gtx_91a09f77',
      retry_count: 0,
      refunded_at: null,
      refund_reason: null,
      created_at: isoThisMonthDay(1),
    },
    {
      id: 'PAY-1010',
      order_id: 'ORD-5010',
      customer_name: 'Aether Robotics',
      amount_cents: 49900,
      currency: 'USD',
      method: 'Wire Transfer',
      card_last4: '0098',
      status: 'succeeded',
      failure_code: null,
      failure_reason: null,
      failure_diagnosis: null,
      gateway_txn_id: 'gtx_91a10g88',
      retry_count: 0,
      refunded_at: null,
      refund_reason: null,
      created_at: isoDaysAgo(1),
    },
  ];

  const tx = db.transaction(() => {
    for (const p of products) insertProduct.run(p);
    for (const o of orders) insertOrder.run(o);
    for (const pay of payments) insertPayment.run(pay);
  });

  tx();
}
