import { z } from 'zod';
import { buildReportCsv, generateAndSaveReport } from '@/lib/reports/generator';
import type { Order, Payment, Product, ReportRecord } from '@/lib/types';
import type { ActionDefinition, ActionExecutionResult } from './types';

const searchPaymentsAction: ActionDefinition<{
  query?: string;
  status?: 'all' | 'succeeded' | 'failed' | 'refunded' | 'pending';
  failureReason?: string;
}> = {
  name: 'search_payments',
  description: 'Search and filter payments by text query, status, or failure reason code.',
  paramsSchema: z.object({
    query: z.string().optional(),
    status: z.enum(['all', 'succeeded', 'failed', 'refunded', 'pending']).optional(),
    failureReason: z.string().optional(),
  }),
  allowedRoles: ['viewer', 'analyst', 'admin'],
  riskLevel: 'low',
  idempotent: true,
  async execute(params, { db }) {
    const conditions: string[] = [];
    const bind: Record<string, string> = {};
    if (params.query) {
      conditions.push(
        '(LOWER(id) LIKE @q OR LOWER(order_id) LIKE @q OR LOWER(customer_name) LIKE @q)'
      );
      bind.q = `%${params.query.toLowerCase()}%`;
    }
    if (params.status && params.status !== 'all') {
      conditions.push('LOWER(status) = @status');
      bind.status = params.status.toLowerCase();
    }
    if (params.failureReason && params.failureReason !== 'all') {
      conditions.push('LOWER(COALESCE(failure_code, \'\')) LIKE @failureReason');
      bind.failureReason = `%${params.failureReason.toLowerCase()}%`;
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const payments = await db.all(`SELECT * FROM payments ${where} ORDER BY created_at DESC`, bind) as Payment[];

    return {
      data: {
        count: payments.length,
        paymentIds: payments.map((p) => p.id),
        firstPaymentId: payments[0]?.id ?? null,
        payments,
      },
      uiEffects: [
        {
          type: 'apply_filter',
          payload: {
            page: 'payments',
            filters: {
              q: params.query ?? '',
              status: params.status ?? 'all',
              failureCode: params.failureReason ?? 'all',
            },
          },
        },
        { type: 'navigate', payload: { route: '/payments' } },
      ],
      beforeState: null,
      afterState: { matchedCount: payments.length, paymentIds: payments.map((p) => p.id) },
    };
  },
  async verify(_params, result) {
    const count = Number(result.data.count ?? -1);
    return {
      ok: count >= 0,
      message: `Verified ${count} payment records returned from PostgreSQL.`,
    };
  },
};

const getPaymentDetailAction: ActionDefinition<{ paymentId: string }> = {
  name: 'get_payment_detail',
  description: 'Fetch a single payment and its linked order, and open the payment detail page.',
  paramsSchema: z.object({
    paymentId: z.string().min(1),
  }),
  allowedRoles: ['viewer', 'analyst', 'admin'],
  riskLevel: 'low',
  idempotent: true,
  async execute(params, { db }) {
    const payment = await db.one('SELECT * FROM payments WHERE UPPER(id) = UPPER($1)', [params.paymentId]) as Payment | undefined;

    if (!payment) {
      throw new Error(`Payment ${params.paymentId} not found.`);
    }

    const order = await db.one('SELECT * FROM orders WHERE id = $1', [payment.order_id]) as Order | undefined;

    return {
      data: {
        paymentId: payment.id,
        status: payment.status,
        failureCode: payment.failure_code,
        payment,
        order: order ?? null,
      },
      uiEffects: [
        { type: 'set_payment_detail', payload: { paymentId: payment.id } },
        { type: 'navigate', payload: { route: `/payments/${payment.id}` } },
      ],
      beforeState: null,
      afterState: { paymentId: payment.id, status: payment.status },
    };
  },
  async verify(params, result, { db }) {
    const row = await db.one('SELECT id, status FROM payments WHERE UPPER(id) = UPPER($1)', [params.paymentId]) as { id: string; status: string } | undefined;
    if (!row) {
      return { ok: false, message: `Payment ${params.paymentId} missing in database.` };
    }
    return {
      ok: row.id === result.data.paymentId,
      message: `Confirmed payment ${row.id} (status: ${row.status}) in PostgreSQL.`,
    };
  },
};

const diagnosePaymentFailureAction: ActionDefinition<{ paymentId: string }> = {
  name: 'diagnose_payment_failure',
  description:
    'Analyze a failed payment record, explain the root cause from gateway codes, and recommend remediation.',
  paramsSchema: z.object({
    paymentId: z.string().min(1),
  }),
  allowedRoles: ['viewer', 'analyst', 'admin'],
  riskLevel: 'low',
  idempotent: true,
  async execute(params, { db }) {
    const payment = await db.one('SELECT * FROM payments WHERE UPPER(id) = UPPER($1)', [params.paymentId]) as Payment | undefined;

    if (!payment) {
      throw new Error(`Payment ${params.paymentId} not found.`);
    }

    if (payment.status !== 'failed') {
      const diag = `Payment ${payment.id} is currently '${payment.status}', not failed.`;
      return {
        data: {
          paymentId: payment.id,
          status: payment.status,
          diagnosis: diag,
          retryable: false,
        },
        uiEffects: [
          { type: 'set_payment_detail', payload: { paymentId: payment.id } },
          { type: 'navigate', payload: { route: `/payments/${payment.id}` } },
        ],
        beforeState: null,
        afterState: { paymentId: payment.id, diagnosis: diag },
      };
    }

    const retryableCodes = new Set(['gateway_timeout']);
    const retryable = Boolean(payment.failure_code && retryableCodes.has(payment.failure_code));
    const recommendedAction = retryable
      ? 'Safe for an admin to retry once upstream gateway latency clears.'
      : payment.failure_code === 'insufficient_funds'
      ? 'Contact customer to fund account or switch to another payment method.'
      : payment.failure_code === 'expired_card' || payment.failure_code === 'invalid_cvc'
      ? 'Request updated card details from customer; do not retry stored card.'
      : 'Require customer 3DS2 verification before re-attempting payment.';

    const diagnosis =
      payment.failure_diagnosis ||
      payment.failure_reason ||
      `Declined with code ${payment.failure_code ?? 'unknown'}.`;

    return {
      data: {
        paymentId: payment.id,
        failureCode: payment.failure_code,
        failureReason: payment.failure_reason,
        diagnosis,
        retryable,
        recommendedAction,
      },
      uiEffects: [
        {
          type: 'set_diagnosis',
          payload: {
            paymentId: payment.id,
            failureCode: payment.failure_code,
            failureReason: payment.failure_reason,
            diagnosis,
            retryable,
            recommendedAction,
          },
        },
        { type: 'set_payment_detail', payload: { paymentId: payment.id } },
        { type: 'navigate', payload: { route: `/payments/${payment.id}` } },
      ],
      beforeState: null,
      afterState: {
        paymentId: payment.id,
        failureCode: payment.failure_code,
        retryable,
        diagnosis,
      },
    };
  },
  async verify(params, result, { db }) {
    const row = await db.one('SELECT id, failure_code FROM payments WHERE UPPER(id) = UPPER($1)', [params.paymentId]) as { id: string; failure_code: string | null } | undefined;
    const hasDiag = typeof result.data.diagnosis === 'string' && result.data.diagnosis.length > 0;
    return {
      ok: Boolean(row && hasDiag),
      message: row
        ? `Confirmed diagnosis for ${row.id} (code: ${row.failure_code ?? 'none'}).`
        : `Payment ${params.paymentId} missing.`,
    };
  },
};

const retryPaymentAction: ActionDefinition<{ paymentId: string }> = {
  name: 'retry_payment',
  description: 'Retry a failed payment (high-risk, admin-only, never auto-retried).',
  paramsSchema: z.object({
    paymentId: z.string().min(1),
  }),
  allowedRoles: ['admin'],
  riskLevel: 'high',
  idempotent: false,
  async execute(params, { db }) {
    const outcome = await db.transaction<ActionExecutionResult | Error>(async (db) => {
      const payment = await db.one('SELECT * FROM payments WHERE UPPER(id) = UPPER($1) FOR UPDATE', [params.paymentId]) as Payment | undefined;

      if (!payment) {
        throw new Error(`Payment ${params.paymentId} not found.`);
      }
      if (payment.status !== 'failed') {
        throw new Error(`Cannot retry payment ${payment.id}: status is '${payment.status}'.`);
      }

      const beforeState = {
        status: payment.status,
        retry_count: payment.retry_count,
        failure_code: payment.failure_code,
      };

      const nonRetryableCodes = new Set(['expired_card', 'invalid_cvc', 'fraud_suspected']);
      const willSucceed = !payment.failure_code || !nonRetryableCodes.has(payment.failure_code);
      const newStatus = willSucceed ? 'succeeded' : 'failed';
      const newRetryCount = payment.retry_count + 1;

      await db.run(`UPDATE payments
         SET status = $1, retry_count = $2, failure_code = $3, failure_reason = $4
         WHERE id = $5`, [newStatus,
        newRetryCount,
        willSucceed ? null : payment.failure_code,
        willSucceed ? null : payment.failure_reason,
        payment.id]);

      if (willSucceed) {
        await db.run(`UPDATE orders SET status = 'paid' WHERE id = $1`, [payment.order_id]);
      }

      if (!willSucceed) {
        return new Error(
          `Gateway declined retry for ${payment.id} (${payment.failure_code}). Customer action required.`
        );
      }

      const updated = await db.one('SELECT * FROM payments WHERE id = $1', [payment.id]) as Payment;

      return {
        data: {
          paymentId: updated.id,
          status: updated.status,
          retryCount: updated.retry_count,
        },
        uiEffects: [
          { type: 'refresh_data', payload: {} },
          { type: 'navigate', payload: { route: `/payments/${updated.id}` } },
        ],
        beforeState,
        afterState: {
          status: updated.status,
          retry_count: updated.retry_count,
          failure_code: updated.failure_code,
        },
      };
    });
    if (outcome instanceof Error) throw outcome;
    return outcome;
  },
  async verify(params, _result, { db }) {
    const row = await db.one('SELECT id, status, retry_count FROM payments WHERE UPPER(id) = UPPER($1)', [params.paymentId]) as { id: string; status: string; retry_count: number } | undefined;
    const ok = Boolean(row && row.status === 'succeeded' && row.retry_count >= 1);
    return {
      ok,
      message: ok
        ? `DB verified ${row!.id} is now '${row!.status}' (retry_count=${row!.retry_count}).`
        : `Verification failed for ${params.paymentId}: status=${row?.status ?? 'missing'}.`,
    };
  },
};

const refundPaymentAction: ActionDefinition<{ paymentId: string; reason?: string }> = {
  name: 'refund_payment',
  description: 'Issue a full refund for a succeeded payment (high-risk, admin-only).',
  paramsSchema: z.object({
    paymentId: z.string().min(1),
    reason: z.string().optional(),
  }),
  allowedRoles: ['admin'],
  riskLevel: 'high',
  idempotent: false,
  async execute(params, { db }) {
    const outcome = await db.transaction<ActionExecutionResult | Error>(async (db) => {
      const payment = await db.one('SELECT * FROM payments WHERE UPPER(id) = UPPER($1) FOR UPDATE', [params.paymentId]) as Payment | undefined;

      if (!payment) {
        throw new Error(`Payment ${params.paymentId} not found.`);
      }
      if (payment.status !== 'succeeded') {
        throw new Error(
          `Cannot refund payment ${payment.id}: status is '${payment.status}' (must be 'succeeded').`
        );
      }

      const reason = params.reason?.trim() || 'Refund requested via WebIntentOS workflow';
      const refundedAt = new Date().toISOString();
      const beforeState = {
        status: payment.status,
        refunded_at: payment.refunded_at,
        refund_reason: payment.refund_reason,
      };

      await db.run(`UPDATE payments SET status = 'refunded', refunded_at = $1, refund_reason = $2 WHERE id = $3`, [refundedAt, reason, payment.id]);
      await db.run(`UPDATE orders SET status = 'refunded' WHERE id = $1`, [payment.order_id]);

      const updated = await db.one('SELECT * FROM payments WHERE id = $1', [payment.id]) as Payment;

      return {
        data: {
          paymentId: updated.id,
          status: updated.status,
          refundedAt: updated.refunded_at,
          refundReason: updated.refund_reason,
        },
        uiEffects: [
          { type: 'refresh_data', payload: {} },
          { type: 'navigate', payload: { route: `/payments/${updated.id}` } },
        ],
        beforeState,
        afterState: {
          status: updated.status,
          refunded_at: updated.refunded_at,
          refund_reason: updated.refund_reason,
        },
      };
    });
    if (outcome instanceof Error) throw outcome;
    return outcome;
  },
  async verify(params, _result, { db }) {
    const row = await db.one('SELECT id, status, refunded_at, order_id FROM payments WHERE UPPER(id) = UPPER($1)', [params.paymentId]) as
      | { id: string; status: string; refunded_at: string | null; order_id: string }
      | undefined;
    const order = row
      ? (await db.one('SELECT status FROM orders WHERE id = $1', [row.order_id]) as
          | { status: string }
          | undefined)
      : undefined;
    const ok = Boolean(row && row.status === 'refunded' && row.refunded_at && order?.status === 'refunded');
    return {
      ok,
      message: ok
        ? `DB verified ${row!.id} refunded and linked order ${row!.order_id} marked refunded.`
        : `Refund verification failed for ${params.paymentId}.`,
    };
  },
};

const searchOrdersAction: ActionDefinition<{
  query?: string;
  status?: 'all' | 'paid' | 'failed' | 'refunded' | 'pending';
}> = {
  name: 'search_orders',
  description: 'Search and filter customer orders by query or status.',
  paramsSchema: z.object({
    query: z.string().optional(),
    status: z.enum(['all', 'paid', 'failed', 'refunded', 'pending']).optional(),
  }),
  allowedRoles: ['viewer', 'analyst', 'admin'],
  riskLevel: 'low',
  idempotent: true,
  async execute(params, { db }) {
    const conditions: string[] = [];
    const bind: Record<string, string> = {};
    if (params.query) {
      conditions.push(
        '(LOWER(o.id) LIKE @q OR LOWER(o.customer_name) LIKE @q OR LOWER(p.name) LIKE @q)'
      );
      bind.q = `%${params.query.toLowerCase()}%`;
    }
    if (params.status && params.status !== 'all') {
      conditions.push('LOWER(o.status) = @status');
      bind.status = params.status.toLowerCase();
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orders = await db.all(`SELECT o.*, p.name as product_name
         FROM orders o
         LEFT JOIN products p ON p.id = o.product_id
         ${where}
         ORDER BY o.created_at DESC`, bind) as Order[];

    return {
      data: {
        count: orders.length,
        orderIds: orders.map((o) => o.id),
        orders,
      },
      uiEffects: [
        {
          type: 'apply_filter',
          payload: {
            page: 'orders',
            filters: {
              q: params.query ?? '',
              status: params.status ?? 'all',
            },
          },
        },
        { type: 'navigate', payload: { route: '/orders' } },
      ],
      beforeState: null,
      afterState: { matchedOrders: orders.length },
    };
  },
  async verify(_params, result) {
    const count = Number(result.data.count ?? -1);
    return {
      ok: count >= 0,
      message: `Verified ${count} orders returned from PostgreSQL.`,
    };
  },
};

const compareProductsAction: ActionDefinition<{ productIds: string[] }> = {
  name: 'compare_products',
  description: 'Load two or more products by ID, SKU, or name and render side-by-side comparison.',
  paramsSchema: z.object({
    productIds: z.array(z.string().min(1)).min(2).max(6),
  }),
  allowedRoles: ['viewer', 'analyst', 'admin'],
  riskLevel: 'low',
  idempotent: true,
  async execute(params, { db }) {
    const allProducts = await db.all('SELECT * FROM products ORDER BY id ASC') as Product[];
    const matched: Product[] = [];
    const seen = new Set<string>();

    for (const token of params.productIds) {
      const needle = token.trim().toLowerCase();
      const found = allProducts.find(
        (p) =>
          p.id.toLowerCase() === needle ||
          p.sku.toLowerCase() === needle ||
          p.name.toLowerCase().includes(needle)
      );
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        matched.push(found);
      }
    }

    if (matched.length < 2) {
      throw new Error(
        `Need at least 2 valid products to compare (matched ${matched.length} for [${params.productIds.join(', ')}]).`
      );
    }

    return {
      data: {
        productIds: matched.map((p) => p.id),
        products: matched,
      },
      uiEffects: [
        { type: 'set_comparison', payload: { products: matched } },
        { type: 'navigate', payload: { route: '/products' } },
      ],
      beforeState: null,
      afterState: { comparedProductIds: matched.map((p) => p.id) },
    };
  },
  async verify(_params, result) {
    const ids = (result.data.productIds as string[] | undefined) ?? [];
    return {
      ok: ids.length >= 2,
      message: `Confirmed side-by-side comparison of ${ids.length} products (${ids.join(', ')}).`,
    };
  },
};

const generateReportAction: ActionDefinition<{
  period?: 'last_month' | 'this_month' | 'last_7_days' | 'all';
  reportType?: 'payments_summary' | 'failure_audit';
}> = {
  name: 'generate_report',
  description: 'Aggregate orders and payments for a period and persist a report record.',
  paramsSchema: z.object({
    period: z.enum(['last_month', 'this_month', 'last_7_days', 'all']).default('last_month'),
    reportType: z.enum(['payments_summary', 'failure_audit']).optional(),
  }),
  allowedRoles: ['analyst', 'admin'],
  riskLevel: 'medium',
  idempotent: true,
  async execute(params, { session }) {
    const report = await generateAndSaveReport(
      params.period ?? 'last_month',
      params.reportType ?? 'payments_summary',
      session.userName
    );
    return {
      data: {
        reportId: report.id,
        title: report.title,
        totalOrders: report.total_orders,
        totalRevenueCents: report.total_revenue_cents,
        report,
      },
      uiEffects: [
        { type: 'set_report', payload: { report } },
        { type: 'refresh_data', payload: {} },
        { type: 'navigate', payload: { route: '/reports' } },
      ],
      beforeState: null,
      afterState: {
        reportId: report.id,
        period: report.period,
        totalOrders: report.total_orders,
        totalRevenueCents: report.total_revenue_cents,
      },
    };
  },
  async verify(_params, result, { db }) {
    const reportId = String(result.data.reportId || '');
    const row = await db.one('SELECT id, total_orders FROM reports WHERE id = $1', [reportId]) as
      | { id: string; total_orders: number }
      | undefined;
    return {
      ok: Boolean(row),
      message: row
        ? `DB verified report ${row.id} persisted (${row.total_orders} orders).`
        : `Report ${reportId} not found in DB.`,
    };
  },
};

const exportReportCsvAction: ActionDefinition<{ reportId: string }> = {
  name: 'export_report_csv',
  description: 'Build and trigger CSV download for an existing report ID (supports {{stepId.reportId}}).',
  paramsSchema: z.object({
    reportId: z.string().min(1),
  }),
  allowedRoles: ['analyst', 'admin'],
  riskLevel: 'medium',
  idempotent: true,
  async execute(params, { db }) {
    const report = await db.one('SELECT * FROM reports WHERE id = $1', [params.reportId]) as ReportRecord | undefined;

    if (!report) {
      throw new Error(`Report ${params.reportId} not found.`);
    }

    const csv = buildReportCsv(report);
    return {
      data: {
        reportId: report.id,
        csvBytes: Buffer.byteLength(csv, 'utf8'),
        rowCount: csv.split('\n').length,
      },
      uiEffects: [
        {
          type: 'download_csv',
          payload: {
            reportId: report.id,
            downloadUrl: `/api/reports/${encodeURIComponent(report.id)}/csv`,
          },
        },
      ],
      beforeState: null,
      afterState: { reportId: report.id, csvBytes: Buffer.byteLength(csv, 'utf8') },
    };
  },
  async verify(_params, result) {
    const bytes = Number(result.data.csvBytes ?? 0);
    return {
      ok: bytes > 0,
      message: `Verified CSV payload generated (${bytes} bytes).`,
    };
  },
};

const navigateAction: ActionDefinition<{ route: string }> = {
  name: 'navigate',
  description: 'Navigate the main application view to a valid dashboard route.',
  paramsSchema: z.object({
    route: z.string().regex(/^\/(products|orders|payments(\/[A-Za-z0-9-]+)?|reports|history)$/),
  }),
  allowedRoles: ['viewer', 'analyst', 'admin'],
  riskLevel: 'low',
  idempotent: true,
  async execute(params) {
    return {
      data: { route: params.route },
      uiEffects: [{ type: 'navigate', payload: { route: params.route } }],
      beforeState: null,
      afterState: { route: params.route },
    };
  },
  async verify(params, result) {
    const ok = result.data.route === params.route;
    return {
      ok,
      message: `Navigation target confirmed: ${params.route}.`,
    };
  },
};

const applyFilterAction: ActionDefinition<{
  page: 'products' | 'orders' | 'payments' | 'history';
  filters: Record<string, string>;
}> = {
  name: 'apply_filter',
  description: 'Apply search or status filters to a dashboard page.',
  paramsSchema: z.object({
    page: z.enum(['products', 'orders', 'payments', 'history']),
    filters: z.record(z.string()),
  }),
  allowedRoles: ['viewer', 'analyst', 'admin'],
  riskLevel: 'low',
  idempotent: true,
  async execute(params) {
    return {
      data: { page: params.page, filters: params.filters },
      uiEffects: [
        { type: 'apply_filter', payload: { page: params.page, filters: params.filters } },
        { type: 'navigate', payload: { route: `/${params.page}` } },
      ],
      beforeState: null,
      afterState: { page: params.page, filters: params.filters },
    };
  },
  async verify(params, result) {
    return {
      ok: result.data.page === params.page,
      message: `Confirmed filter application on /${params.page}.`,
    };
  },
};

export const ACTION_REGISTRY: Record<string, ActionDefinition<any>> = {
  search_payments: searchPaymentsAction,
  get_payment_detail: getPaymentDetailAction,
  diagnose_payment_failure: diagnosePaymentFailureAction,
  retry_payment: retryPaymentAction,
  refund_payment: refundPaymentAction,
  search_orders: searchOrdersAction,
  compare_products: compareProductsAction,
  generate_report: generateReportAction,
  export_report_csv: exportReportCsvAction,
  navigate: navigateAction,
  apply_filter: applyFilterAction,
};

export function getActionCatalogSummary() {
  return Object.values(ACTION_REGISTRY).map((a) => ({
    name: a.name,
    description: a.description,
    allowedRoles: a.allowedRoles,
    riskLevel: a.riskLevel,
    idempotent: a.idempotent,
  }));
}
