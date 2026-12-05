'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';
import { useIntentStore } from '@/store/useIntentStore';
import type { Payment } from '@/lib/types';

function formatMoney(cents: number, currency = 'USD') {
  return `${currency} ${(cents / 100).toFixed(2)}`;
}

const STATUS_BADGE: Record<string, string> = {
  succeeded: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
  refunded: 'bg-amber-100 text-amber-800',
  pending: 'bg-slate-100 text-slate-700',
};

export default function PaymentsPage() {
  const { filters, setPageFilter, dataVersion } = useIntentStore();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  const { q, status, failureCode } = filters.payments;

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status && status !== 'all') params.set('status', status);
    if (failureCode && failureCode !== 'all') params.set('failureCode', failureCode);

    fetch(`/api/payments?${params.toString()}`)
      .then((res) => res.json())
      .then((data: { payments?: Payment[] }) => {
        if (active && data.payments) {
          setPayments(data.payments);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, status, failureCode, dataVersion]);

  const succeededCount = payments.filter((p) => p.status === 'succeeded').length;
  const failedCount = payments.filter((p) => p.status === 'failed').length;
  const refundedCount = payments.filter((p) => p.status === 'refunded').length;
  const capturedCents = payments
    .filter((p) => p.status === 'succeeded')
    .reduce((acc, p) => acc + p.amount_cents, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Payments</h1>
        <p className="text-sm text-slate-500">
          Inspect live transactions, diagnose declines, retry transient failures, or issue refunds.
        </p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-xs text-slate-500">Captured Volume</p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            ${(capturedCents / 100).toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-xs text-slate-500">Succeeded</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">{succeededCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-xs text-slate-500">Failed</p>
          <p className="mt-1 text-lg font-bold text-rose-700">{failedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-xs text-slate-500">Refunded</p>
          <p className="mt-1 text-lg font-bold text-amber-700">{refundedCount}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setPageFilter('payments', { q: e.target.value })}
            placeholder="Search PAY-ID, order ID, customer, or failure code..."
            className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setPageFilter('payments', { status: e.target.value })}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="succeeded">Succeeded</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
        <select
          value={failureCode}
          onChange={(e) => setPageFilter('payments', { failureCode: e.target.value })}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">All Failure Reasons</option>
          <option value="insufficient_funds">insufficient_funds</option>
          <option value="expired_card">expired_card</option>
          <option value="gateway_timeout">gateway_timeout</option>
          <option value="fraud_suspected">fraud_suspected</option>
          <option value="invalid_cvc">invalid_cvc</option>
        </select>
      </div>

      {/* Payments Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Payment ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Failure Code</th>
                <th className="px-4 py-3 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading payments...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No matching payments found.
                  </td>
                </tr>
              ) : (
                payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-700">
                      <Link href={`/payments/${pay.id}`} className="hover:underline">
                        {pay.id}
                      </Link>
                      <div className="font-normal text-slate-400">{pay.order_id}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{pay.customer_name}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatMoney(pay.amount_cents, pay.currency)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {pay.method} ···· {pay.card_last4}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase ${
                          STATUS_BADGE[pay.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {pay.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-rose-700">
                      {pay.failure_code || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/payments/${pay.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Inspect
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
