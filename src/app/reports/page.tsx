'use client';

import { useEffect, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, Shield } from 'lucide-react';
import { useIntentStore } from '@/store/useIntentStore';
import type { ReportRecord } from '@/lib/types';

export default function ReportsPage() {
  const { session, latestReport, setLatestReport, dataVersion, bumpDataVersion } =
    useIntentStore();
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [period, setPeriod] = useState<'last_month' | 'this_month' | 'last_7_days' | 'all'>(
    'last_month'
  );
  const [reportType, setReportType] = useState<'payments_summary' | 'failure_audit'>(
    'payments_summary'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canReport = session.role === 'analyst' || session.role === 'admin';

  useEffect(() => {
    fetch('/api/reports')
      .then((res) => res.json())
      .then((data: { reports?: ReportRecord[] }) => {
        if (data.reports) {
          setReports(data.reports);
          if (!latestReport && data.reports.length > 0) {
            setLatestReport(data.reports[0]);
          }
        }
      })
      .catch(() => {
        // ignore
      });
  }, [dataVersion, latestReport, setLatestReport]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period, reportType }),
      });
      const data = (await res.json()) as { report?: ReportRecord; error?: string };
      if (!res.ok || !data.report) {
        setError(data.error || 'Failed to generate report');
      } else {
        setLatestReport(data.report);
        bumpDataVersion();
      }
    } finally {
      setBusy(false);
    }
  }

  const activeSummary = latestReport
    ? (JSON.parse(latestReport.summary_json) as {
        periodLabel: string;
        failureBreakdown: Record<string, number>;
        payments: Array<{
          id: string;
          order_id: string;
          customer_name: string;
          amount_cents: number;
          currency: string;
          status: string;
          failure_code: string | null;
        }>;
      })
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports & CSV Exports</h1>
          <p className="text-sm text-slate-500">
            Generate financial reconciliation reports and export CSV snapshots.
          </p>
        </div>
        {!canReport && (
          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
            <Shield className="h-3.5 w-3.5" />
            Analyst or Admin role required to generate/export reports
          </span>
        )}
      </div>

      {/* Generator Form */}
      <form
        onSubmit={(e) => void handleGenerate(e)}
        className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4"
      >
        <div>
          <label className="block text-xs font-medium text-slate-600">Period</label>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as typeof period)}
            disabled={!canReport || busy}
            className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            <option value="last_month">Last Month</option>
            <option value="this_month">This Month (MTD)</option>
            <option value="last_7_days">Last 7 Days</option>
            <option value="all">All Time</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as typeof reportType)}
            disabled={!canReport || busy}
            className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            <option value="payments_summary">Payments & Orders Summary</option>
            <option value="failure_audit">Failure Audit</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={!canReport || busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <BarChart3 className="h-4 w-4" />
          {busy ? 'Generating...' : 'Generate Report'}
        </button>

        {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
      </form>

      {/* Active Report Detail */}
      {latestReport && activeSummary && (
        <section className="rounded-xl border border-indigo-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 bg-indigo-50/60 px-4 py-3">
            <div>
              <span className="font-mono text-xs text-indigo-600">{latestReport.id}</span>
              <h2 className="text-base font-semibold text-slate-900">{latestReport.title}</h2>
            </div>
            <a
              href={canReport ? `/api/reports/${latestReport.id}/csv` : undefined}
              onClick={(e) => {
                if (!canReport) e.preventDefault();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium shadow-sm ${
                canReport
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'cursor-not-allowed bg-slate-200 text-slate-500'
              }`}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </a>
          </div>

          <div className="grid grid-cols-2 gap-4 border-b border-slate-100 p-4 sm:grid-cols-5">
            <div>
              <p className="text-xs text-slate-500">Captured Revenue</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                ${(latestReport.total_revenue_cents / 100).toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Orders</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{latestReport.total_orders}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Succeeded</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">
                {latestReport.succeeded_payments}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Failed</p>
              <p className="mt-1 text-lg font-bold text-rose-700">
                {latestReport.failed_payments}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Refunded</p>
              <p className="mt-1 text-lg font-bold text-amber-700">
                {latestReport.refunded_payments}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Included Payments ({activeSummary.payments.length})
            </h3>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Payment ID</th>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Failure Code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeSummary.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-3 font-mono font-semibold text-slate-900">{p.id}</td>
                    <td className="py-2 pr-3 font-mono text-slate-500">{p.order_id}</td>
                    <td className="py-2 pr-3 text-slate-800">{p.customer_name}</td>
                    <td className="py-2 pr-3 font-medium text-slate-900">
                      {p.currency} ${(p.amount_cents / 100).toFixed(2)}
                    </td>
                    <td className="py-2 pr-3 uppercase font-semibold">{p.status}</td>
                    <td className="py-2 font-mono text-rose-700">{p.failure_code ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Historical Reports */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <FileSpreadsheet className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-900">Saved Reports</h2>
        </div>
        {reports.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">
            No reports generated yet. Generate one above or run an intent like &ldquo;Prepare a
            report using last month&apos;s data&rdquo;.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {reports.map((rpt) => (
              <div
                key={rpt.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50"
              >
                <button
                  type="button"
                  onClick={() => setLatestReport(rpt)}
                  className="text-left"
                >
                  <div className="font-medium text-slate-900">{rpt.title}</div>
                  <div className="text-xs text-slate-500">
                    {rpt.id} · Created by {rpt.created_by} ·{' '}
                    {new Date(rpt.created_at).toLocaleString()}
                  </div>
                </button>
                {canReport && (
                  <a
                    href={`/api/reports/${rpt.id}/csv`}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
