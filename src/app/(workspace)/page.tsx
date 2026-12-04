import { Suspense } from "react";
import { can } from "@/lib/auth/policy";
import { requirePermission } from "@/lib/auth/access";
import Link from "next/link";
import { getOverview } from "@/lib/repositories/reports";
import { money } from "@/lib/dashboard/format";
import { Heading, Pending, Stat } from "@/components/dashboard/ui";

export default function OverviewPage() {
  return (
    <>
      <Heading title="Operations overview"
        detail="Live summary of your simulated payment workspace." />
      <Suspense fallback={<Pending />}><OverviewData /></Suspense>
    </>
  );
}

async function OverviewData() {
  const actor = await requirePermission("overview.read");
  const data = await getOverview();
  return (
    <>
      <div className="wi-grid">
        <Stat title="Products" value={data.products} />
        <Stat title="Orders" value={data.orders} />
        <Stat title="Payments" value={data.total} />
        <Stat title="Failed payments" value={data.counts.failed} />
        <Stat title="Succeeded amount" value={money(data.capturedCents)} />
      </div>
      <div className="wi-card">
        <h2>Available workflows</h2>
        <div className="wi-actions">
          <Link className="wi-button" href="/intent">Open Intent</Link>
          <Link className="wi-link" href="/history">View my history</Link>
          <Link className="wi-link" href="/products">Browse products</Link>
          {can(actor.role, "payments.read") &&
            <Link className="wi-link" href="/payments?status=failed">
              View failed payments
            </Link>}
          {can(actor.role, "reports.read") &&
            <Link className="wi-link" href="/reports">View reports</Link>}
        </div>
      </div>
      <p className="wi-notice">
        Intent mode is ready: open Intent to describe, review and execute a workflow.
      </p>
    </>
  );
}