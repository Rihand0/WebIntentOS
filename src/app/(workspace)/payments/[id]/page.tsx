import { Suspense } from "react";
import { can } from "@/lib/auth/policy";
import { requirePermission } from "@/lib/auth/access";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getPaymentDetail } from "@/lib/repositories/payments";
import { dateTime, label, money } from "@/lib/dashboard/format";
import { Heading, Pending, Status } from "@/components/dashboard/ui";

type Props = { params: Promise<{ id: string }> };

export default function PaymentDetailPage(props: Props) {
  return <Suspense fallback={<Pending />}><Detail {...props} /></Suspense>;
}

async function Detail({ params }: Props) {
  const actor = await requirePermission("payments.read");
  const { id } = await params;
  if (!/^PAY-\d+$/.test(id)) notFound();
  const row = await getPaymentDetail(id);
  if (!row) notFound();
  const { payment: p, order: o } = row;

  return (
    <>
      <Link href="/payments" className="wi-link">Back to payments</Link>
      <Heading title={p.id} detail={"Simulated transaction for " + p.customerName} />
      <section className="wi-card">
        <h2>Transaction details</h2>
        <dl className="wi-detail">
          <dt>Status</dt><dd><Status value={p.status} /></dd>
          <dt>Amount</dt><dd>{money(p.amountCents)}</dd>
          <dt>Method</dt><dd>{p.method} / ****{p.cardLast4 ?? "—"}</dd>
          <dt>Gateway reference</dt><dd>{p.gatewayTxnId}</dd>
          <dt>Created</dt><dd>{dateTime(p.createdAt)}</dd>
          <dt>Retries</dt><dd>{p.retryCount}</dd>
          <dt>Order</dt><dd>{o.id} <Status value={o.status} /></dd>
        </dl>
      </section>
      <section className="wi-card">
        <h2>Failure diagnosis</h2>
        <dl className="wi-detail">
          <dt>Failure code</dt><dd>{label(p.failureCode ?? "none")}</dd>
          <dt>Reason</dt><dd>{p.failureReason ?? "No failure recorded."}</dd>
          <dt>Recommendation</dt><dd>{p.failureDiagnosis ?? "Not applicable."}</dd>
          <dt>Refunded at</dt><dd>{p.refundedAt ? dateTime(p.refundedAt) : "—"}</dd>
          <dt>Refund reason</dt><dd>{p.refundReason ?? "—"}</dd>
        </dl>
      </section>
      <section className="wi-card">
        <h2>Controlled actions</h2>
        <p className="wi-muted">Each action opens a plan for review. No real payments.</p>
        <div className="wi-intent-row">
          <Link className="wi-link" href={{
            pathname: "/intent", query: { prompt: "diagnose " + p.id },
          }}>Diagnose</Link>
          {can(actor.role, "payments.retry") && p.status === "failed" &&
            p.failureCode === "gateway_timeout" && p.retryCount < 3 &&
            <Link className="wi-link" href={{
              pathname: "/intent", query: { prompt: "retry " + p.id },
            }}>Prepare simulated retry</Link>}
          {can(actor.role, "payments.refund") && p.status === "succeeded" &&
            <Link className="wi-link" href={{
              pathname: "/intent", query: { prompt: "refund " + p.id + " because " },
            }}>Prepare full simulated refund</Link>}
        </div>
      </section>
    </>
  );
}