import { Suspense } from "react";
import { connection } from "next/server";
import { PERIOD } from "@/lib/dashboard/options";
import { choose } from "@/lib/dashboard/query";
import type { QueryProps } from "@/lib/dashboard/query";
import { label, money } from "@/lib/dashboard/format";
import { getReport } from "@/lib/repositories/reports";
import { Heading, Pending, Empty, Stat, Table } from "@/components/dashboard/ui";
import { SelectFilter } from "@/components/dashboard/filters";

export default function ReportsPage(props: QueryProps) {
  return <>
    <Heading title="Reports" detail="Live payment and order summaries in USD." />
    <Suspense fallback={<Pending />}><ReportData {...props} /></Suspense>
  </>;
}

async function ReportData({ searchParams }: QueryProps) {
  await connection();
  const query = await searchParams;
  const period = choose(query.period, PERIOD, "all");
  const data = await getReport(period);
  return (
    <>
      <form action="/reports" method="get" className="wi-filters">
        <SelectFilter name="period" title="Period" options={PERIOD} value={period} />
        <button className="wi-button" type="submit">Apply</button>
      </form>
      <div className="wi-grid">
        <Stat title="Orders" value={data.orders} />
        <Stat title="Payments" value={data.total} />
        <Stat title="Succeeded amount" value={money(data.capturedCents)} />
        <Stat title="Refunded amount" value={money(data.refundedCents)} />
      </div>
       <Table headings={["Payment status", "Count"]}>
        {Object.entries(data.counts).map(([status, total]) => (
          <tr key={status}><td>{label(status)}</td><td>{total}</td></tr>
        ))}
      </Table>
      <section>
        <h2 className="wi-heading">Failed payment breakdown</h2>
        {data.failures.length === 0 ? <Empty message="No failures in this period." /> :
          <Table headings={["Failure code", "Count"]}>
            {data.failures.map((f) => (
              <tr key={f.code ?? "unknown"}>
                <td>{label(f.code ?? "unknown")}</td><td>{f.total}</td>
              </tr>
            ))}
          </Table>}
      </section>
      <p className="wi-muted">UTC creation-date window; amounts reflect
        current payment status, not settlement or accounting revenue.</p>
    </>
  );
}