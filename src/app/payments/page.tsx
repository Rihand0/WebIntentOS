import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { FAILURE, PAYMENT } from "@/lib/dashboard/options";
import { choose, pageNumber, searchText } from "@/lib/dashboard/query";
import type { QueryProps } from "@/lib/dashboard/query";
import { listPayments } from "@/lib/repositories/payments";
import { dateTime, label, money } from "@/lib/dashboard/format";
import { Heading, Pending, Empty, Table, Status } from "@/components/dashboard/ui";
import { SearchForm, SelectFilter, Pagination } from "@/components/dashboard/filters";

export default function PaymentsPage(props: QueryProps) {
  return <>
    <Heading title="Payments" detail="Find transactions and investigate failures." />
    <Suspense fallback={<Pending />}><PaymentData {...props} /></Suspense>
  </>;
}

async function PaymentData({ searchParams }: QueryProps) {
  await connection();
  const query = await searchParams;
  const q = searchText(query);
  const status = choose(query.status, PAYMENT, "all");
  const failure = choose(query.failure, FAILURE, "all");
  const data = await listPayments(q, status, failure, pageNumber(query));
  return (
    <>
      <SearchForm path="/payments" q={q}>
        <SelectFilter name="status" title="Status" options={PAYMENT} value={status} />
        <SelectFilter name="failure" title="Failure code"
          options={FAILURE} value={failure} />
      </SearchForm>
      {data.rows.length === 0 ? <Empty /> :
        <Table headings={["Payment", "Order", "Customer", "Amount", "Status",
          "Failure", "Created"]}>
          {data.rows.map((p) => (
            <tr key={p.id}>
              <td><Link className="wi-link" href={"/payments/" + p.id}>
                {p.id}</Link></td>
              <td>{p.orderId}</td><td>{p.customerName}</td>
              <td>{money(p.amountCents)}</td><td><Status value={p.status} /></td>
              <td>{p.failureCode ? label(p.failureCode) : "—"}</td>
              <td>{dateTime(p.createdAt)}</td>
            </tr>
          ))}
        </Table>}
      <Pagination path="/payments" filters={{ q, status, failure }} {...data} />
    </>
  );
}