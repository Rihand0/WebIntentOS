import { getDb } from '@/lib/db';
import type { Payment, ReportRecord } from '@/lib/types';

export type ReportPeriod = 'last_month' | 'this_month' | 'last_7_days' | 'all';

function getDateWindow(period: ReportPeriod): { startIso: string | null; endIso: string | null; label: string } {
  const now = new Date();
  if (period === 'last_month') {
    const year = now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
    const month = now.getUTCMonth() === 0 ? 11 : now.getUTCMonth() - 1;
    const start = new Date(Date.UTC(year, month, 1, 0, 0, 0));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
    const monthName = start.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return { startIso: start.toISOString(), endIso: end.toISOString(), label: monthName };
  }
  if (period === 'this_month') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
    const monthName = start.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return { startIso: start.toISOString(), endIso: null, label: `${monthName} (MTD)` };
  }
  if (period === 'last_7_days') {
    const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { startIso: start.toISOString(), endIso: null, label: 'Last 7 Days' };
  }
  return { startIso: null, endIso: null, label: 'All Time' };
}

export function generateAndSaveReport(
  period: ReportPeriod,
  reportType: string,
  createdBy: string
): ReportRecord {
  const db = getDb();
  const window = getDateWindow(period);

  const conditions: string[] = [];
  const params: Record<string, string> = {};
  if (window.startIso) {
    conditions.push('created_at >= @startIso');
    params.startIso = window.startIso;
  }
  if (window.endIso) {
    conditions.push('created_at < @endIso');
    params.endIso = window.endIso;
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const payments = db
    .prepare(`SELECT * FROM payments ${where} ORDER BY created_at DESC`)
    .all(params) as Payment[];

  const ordersCountRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM orders ${where}`)
    .get(params) as { cnt: number };

  let totalRevenueCents = 0;
  let succeededPayments = 0;
  let failedPayments = 0;
  let refundedPayments = 0;
  const failureBreakdown: Record<string, number> = {};

  for (const p of payments) {
    if (p.status === 'succeeded') {
      totalRevenueCents += p.amount_cents;
      succeededPayments += 1;
    } else if (p.status === 'failed') {
      failedPayments += 1;
      const code = p.failure_code || 'unknown';
      failureBreakdown[code] = (failureBreakdown[code] || 0) + 1;
    } else if (p.status === 'refunded') {
      refundedPayments += 1;
    }
  }

  const id = `RPT-${Date.now().toString(36).toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const title = `${reportType === 'failure_audit' ? 'Failure Audit' : 'Payments & Orders'} Report — ${window.label}`;

  const summary = {
    periodLabel: window.label,
    startIso: window.startIso,
    endIso: window.endIso,
    failureBreakdown,
    payments: payments.map((p) => ({
      id: p.id,
      order_id: p.order_id,
      customer_name: p.customer_name,
      amount_cents: p.amount_cents,
      currency: p.currency,
      status: p.status,
      failure_code: p.failure_code,
      created_at: p.created_at,
    })),
  };

  const record: ReportRecord = {
    id,
    title,
    period,
    report_type: reportType,
    total_orders: ordersCountRow.cnt,
    total_revenue_cents: totalRevenueCents,
    succeeded_payments: succeededPayments,
    failed_payments: failedPayments,
    refunded_payments: refundedPayments,
    summary_json: JSON.stringify(summary),
    created_by: createdBy,
    created_at: createdAt,
  };

  db.prepare(`
    INSERT INTO reports (
      id, title, period, report_type, total_orders, total_revenue_cents,
      succeeded_payments, failed_payments, refunded_payments, summary_json,
      created_by, created_at
    ) VALUES (
      @id, @title, @period, @report_type, @total_orders, @total_revenue_cents,
      @succeeded_payments, @failed_payments, @refunded_payments, @summary_json,
      @created_by, @created_at
    )
  `).run(record);

  return record;
}

function escapeCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildReportCsv(report: ReportRecord): string {
  const summary = JSON.parse(report.summary_json) as {
    periodLabel: string;
    payments: Array<{
      id: string;
      order_id: string;
      customer_name: string;
      amount_cents: number;
      currency: string;
      status: string;
      failure_code: string | null;
      created_at: string;
    }>;
  };

  const lines: string[] = [
    ['Report ID', 'Title', 'Period', 'Total Orders', 'Captured Revenue (USD)', 'Succeeded', 'Failed', 'Refunded']
      .map(escapeCsvCell)
      .join(','),
    [
      report.id,
      report.title,
      summary.periodLabel,
      report.total_orders,
      (report.total_revenue_cents / 100).toFixed(2),
      report.succeeded_payments,
      report.failed_payments,
      report.refunded_payments,
    ]
      .map(escapeCsvCell)
      .join(','),
    '',
    ['Payment ID', 'Order ID', 'Customer', 'Amount', 'Currency', 'Status', 'Failure Code', 'Created At']
      .map(escapeCsvCell)
      .join(','),
  ];

  for (const p of summary.payments) {
    lines.push(
      [
        p.id,
        p.order_id,
        p.customer_name,
        (p.amount_cents / 100).toFixed(2),
        p.currency,
        p.status,
        p.failure_code ?? '',
        p.created_at,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\n');
}
