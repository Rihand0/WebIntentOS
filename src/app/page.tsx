import { Suspense } from "react";
import { connection } from "next/server";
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
  await connection();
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
        <h2>Start an investigation</h2>
        <p className="wi-muted">
          Find a failed payment and inspect its linked order.
        </p>
        <div className="wi-actions">
          <Link className="wi-link" href="/payments?status=failed">
            View failed payments
          </Link>
          <Link className="wi-link" href="/reports">View reports</Link>
        </div>
      </div>
      <p className="wi-notice">
        Manual mode: the AI intent engine arrives in later chunks.
      </p>
    </>
  );
}