'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, History } from 'lucide-react';
import { useIntentStore } from '@/store/useIntentStore';
import type { AuditLogEntry } from '@/lib/types';

const STATUS_STYLE: Record<string, string> = {
  success: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
  blocked: 'bg-red-100 text-red-800',
  retrying: 'bg-amber-100 text-amber-800',
};

export default function HistoryPage() {
  const { filters, setPageFilter, dataVersion, bumpDataVersion } = useIntentStore();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [runFilter, setRunFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const { status, action } = filters.history;

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (status && status !== 'all') params.set('status', status);
    if (action && action !== 'all') params.set('action', action);
    if (runFilter.trim()) params.set('runId', runFilter.trim());

    fetch(`/api/history?${params.toString()}`)
      .then((res) => res.json())
      .then((data: { logs?: AuditLogEntry[] }) => {
        if (active && data.logs) setLogs(data.logs);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, action, runFilter, dataVersion]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <History className="h-5 w-5 text-indigo-600" />
            Action History (Append-Only Audit Log)
          </h1>
          <p className="text-sm text-slate-500">
            Immutable log of every workflow plan, step execution, permission check, and
            before/after state transition.
          </p>
        </div>
        <button
          type="button"
          onClick={bumpDataVersion}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Refresh Log
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <input
          type="text"
          value={runFilter}
          onChange={(e) => setRunFilter(e.target.value)}
          placeholder="Filter by exact Run ID (e.g. run_...)..."
          className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <select
          value={status}
          onChange={(e) => setPageFilter('history', { status: e.target.value })}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
          <option value="retrying">Retrying</option>
          <option value="blocked">Blocked</option>
        </select>

        <select
          value={action}
          onChange={(e) => setPageFilter('history', { action: e.target.value })}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700"
        >
          <option value="all">All Actions</option>
          <option value="search_payments">search_payments</option>
          <option value="get_payment_detail">get_payment_detail</option>
          <option value="diagnose_payment_failure">diagnose_payment_failure</option>
          <option value="retry_payment">retry_payment</option>
          <option value="refund_payment">refund_payment</option>
          <option value="search_orders">search_orders</option>
          <option value="compare_products">compare_products</option>
          <option value="generate_report">generate_report</option>
          <option value="export_report_csv">export_report_csv</option>
          <option value="navigate">navigate</option>
          <option value="apply_filter">apply_filter</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="w-8 px-3 py-3"></th>
                <th className="px-3 py-3">Timestamp</th>
                <th className="px-3 py-3">Run ID</th>
                <th className="px-3 py-3">User / Role</th>
                <th className="px-3 py-3">Intent</th>
                <th className="px-3 py-3">Step / Action</th>
                <th className="px-3 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading audit log...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No audit entries yet. Run a workflow or manual mutation to record entries.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => {
                  const expanded = expandedId === entry.id;
                  return (
                    <FragmentRow
                      key={entry.id}
                      entry={entry}
                      expanded={expanded}
                      onToggle={() => setExpandedId(expanded ? null : entry.id)}
                    />
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function FragmentRow({
  entry,
  expanded,
  onToggle,
}: {
  entry: AuditLogEntry;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr onClick={onToggle} className="cursor-pointer hover:bg-slate-50">
        <td className="px-3 py-2.5 text-slate-400">
          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
          {new Date(entry.timestamp).toLocaleString()}
        </td>
        <td className="px-3 py-2.5 font-mono text-slate-700">{entry.run_id}</td>
        <td className="px-3 py-2.5">
          <div className="font-medium text-slate-900">{entry.user_name}</div>
          <div className="uppercase text-[10px] text-slate-500">{entry.role}</div>
        </td>
        <td className="max-w-xs truncate px-3 py-2.5 text-slate-800" title={entry.intent}>
          {entry.intent}
        </td>
        <td className="px-3 py-2.5 font-mono font-semibold text-indigo-700">
          {entry.step_id}: {entry.action}
        </td>
        <td className="px-3 py-2.5">
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
              STATUS_STYLE[entry.status] || 'bg-slate-100 text-slate-700'
            }`}
          >
            {entry.status}
          </span>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-slate-50/80">
          <td colSpan={7} className="px-4 py-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <p className="mb-1 font-semibold text-slate-700">Params</p>
                <pre className="overflow-x-auto rounded bg-slate-900 p-2 font-mono text-[11px] text-slate-100">
                  {entry.params_json}
                </pre>
              </div>
              <div>
                <p className="mb-1 font-semibold text-slate-700">Full Plan</p>
                <pre className="overflow-x-auto rounded bg-slate-900 p-2 font-mono text-[11px] text-slate-100">
                  {entry.plan_json}
                </pre>
              </div>
              <div>
                <p className="mb-1 font-semibold text-slate-700">Before State</p>
                <pre className="overflow-x-auto rounded bg-white p-2 font-mono text-[11px] text-slate-700 border border-slate-200">
                  {entry.before_state_json || 'null'}
                </pre>
              </div>
              <div>
                <p className="mb-1 font-semibold text-slate-700">After State</p>
                <pre className="overflow-x-auto rounded bg-white p-2 font-mono text-[11px] text-slate-700 border border-slate-200">
                  {entry.after_state_json || 'null'}
                </pre>
              </div>
            </div>
            {entry.error && (
              <p className="mt-2 rounded border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-800">
                Error: {entry.error}
              </p>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
