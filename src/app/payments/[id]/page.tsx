'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, CheckCircle2, RefreshCw, RotateCcw, Shield } from 'lucide-react';
import { useIntentStore } from '@/store/useIntentStore';
import type { Order, Payment } from '@/lib/types';

export default function PaymentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    session,
    setSelectedPaymentId,
    activeDiagnosis,
    dataVersion,
    bumpDataVersion,
  } = useIntentStore();

  const [payment, setPayment] = useState<Payment | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [refundReason, setRefundReason] = useState('Customer requested refund');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSelectedPaymentId(id);
    return () => setSelectedPaymentId(null);
  }, [id, setSelectedPaymentId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/payments/${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Payment not found'))))
      .then((data: { payment: Payment; order: Order | null }) => {
        if (active) {
          setPayment(data.payment);
          setOrder(data.order);
        }
      })
      .catch(() => {
        if (active) setPayment(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, dataVersion]);

  async function handleManualRetry() {
    if (!payment) return;
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/payments/${payment.id}/retry`, { method: 'POST' });
      const data = (await res.json()) as { payment?: Payment; error?: string };
      if (!res.ok) {
        setActionMessage({ type: 'err', text: data.error || 'Retry failed' });
      } else {
        setActionMessage({ type: 'ok', text: `Payment ${payment.id} succeeded on retry.` });
      }
      bumpDataVersion();
    } finally {
      setBusy(false);
    }
  }

  async function handleManualRefund() {
    if (!payment) return;
    if (!window.confirm(`Confirm refunding ${payment.id} ($${(payment.amount_cents / 100).toFixed(2)})?`)) {
      return;
    }
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/payments/${payment.id}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: refundReason }),
      });
      const data = (await res.json()) as { payment?: Payment; error?: string };
      if (!res.ok) {
        setActionMessage({ type: 'err', text: data.error || 'Refund failed' });
      } else {
        setActionMessage({ type: 'ok', text: `Payment ${payment.id} refunded.` });
      }
      bumpDataVersion();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading payment {id}...
      </div>
    );
  }

  if (!payment) {
    return (
      <div className="space-y-4">
        <Link
          href="/payments"
          className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Payments
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          Payment {id} was not found.
        </div>
      </div>
    );
  }

  const isAdmin = session.role === 'admin';
  const matchingDiagnosis =
    activeDiagnosis && activeDiagnosis.paymentId.toUpperCase() === payment.id.toUpperCase()
      ? activeDiagnosis
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/payments"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Payments
          </Link>
          <h1 className="mt-1 flex items-center gap-3 text-xl font-bold text-slate-900">
            <span className="font-mono">{payment.id}</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                payment.status === 'succeeded'
                  ? 'bg-emerald-100 text-emerald-800'
                  : payment.status === 'failed'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {payment.status}
            </span>
          </h1>
        </div>
      </div>

      {actionMessage && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            actionMessage.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {actionMessage.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {actionMessage.text}
        </div>
      )}

      {/* Failure Diagnosis Card */}
      {payment.status === 'failed' && (
        <section className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div className="space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-rose-950">Failure Root Cause</h2>
                {payment.failure_code && (
                  <span className="rounded bg-rose-200/80 px-2 py-0.5 font-mono text-xs font-semibold text-rose-900">
                    {payment.failure_code}
                  </span>
                )}
              </div>
              <p className="text-rose-900">{payment.failure_reason}</p>
              {(matchingDiagnosis?.diagnosis || payment.failure_diagnosis) && (
                <div className="rounded-lg border border-rose-200 bg-white p-3 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Diagnostic Analysis: </span>
                  {matchingDiagnosis?.diagnosis || payment.failure_diagnosis}
                  {matchingDiagnosis?.recommendedAction && (
                    <div className="mt-1.5 font-medium text-indigo-700">
                      Recommended: {matchingDiagnosis.recommendedAction}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Core Metadata */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Transaction Details</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Customer</dt>
              <dd className="font-medium text-slate-900">{payment.customer_name}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Amount</dt>
              <dd className="font-semibold text-slate-900">
                {payment.currency} ${(payment.amount_cents / 100).toFixed(2)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Method</dt>
              <dd className="text-slate-800">
                {payment.method} ···· {payment.card_last4}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Gateway Txn ID</dt>
              <dd className="font-mono text-xs text-slate-700">{payment.gateway_txn_id}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Retry Count</dt>
              <dd className="text-slate-800">{payment.retry_count}</dd>
            </div>
            {payment.refunded_at && (
              <>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Refunded At</dt>
                  <dd className="text-amber-800">
                    {new Date(payment.refunded_at).toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Refund Reason</dt>
                  <dd className="text-amber-800">{payment.refund_reason}</dd>
                </div>
              </>
            )}
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Linked Order</h2>
          {order ? (
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Order ID</dt>
                <dd className="font-mono text-xs font-semibold text-slate-900">{order.id}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Product</dt>
                <dd className="text-slate-900">{order.product_name || order.product_id}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Quantity</dt>
                <dd className="text-slate-800">{order.quantity}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Order Status</dt>
                <dd className="font-semibold uppercase text-slate-800">{order.status}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Email</dt>
                <dd className="text-slate-700">{order.customer_email}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No order linked.</p>
          )}
        </section>
      </div>

      {/* Manual Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Manual Payment Actions</h2>
          {!isAdmin && (
            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
              <Shield className="h-3.5 w-3.5" />
              Role &ldquo;{session.role}&rdquo; is read-only for payment mutations (admin required)
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-4">
          {payment.status === 'failed' && (
            <button
              type="button"
              disabled={!isAdmin || busy}
              onClick={() => void handleManualRetry()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" />
              Retry Payment
            </button>
          )}

          {payment.status === 'succeeded' && (
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-500">Refund Reason</label>
                <input
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  disabled={!isAdmin || busy}
                  className="mt-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
                />
              </div>
              <button
                type="button"
                disabled={!isAdmin || busy}
                onClick={() => void handleManualRefund()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                Refund Payment
              </button>
            </div>
          )}

          {payment.status === 'refunded' && (
            <p className="text-xs text-slate-500">
              This payment has already been refunded. No further mutations available.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
