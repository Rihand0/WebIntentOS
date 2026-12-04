import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { ORDER } from "@/lib/dashboard/options";
import { choose, pageNumber, searchText } from "@/lib/dashboard/query";
import type { QueryProps } from "@/lib/dashboard/query";
import { listOrders } from "@/lib/repositories/orders";
import { dateTime, money } from "@/lib/dashboard/format";
import { Heading, Pending, Empty, Table, Status } from "@/components/dashboard/ui";
import { SearchForm, SelectFilter, Pagination } from "@/components/dashboard/filters";

export default function OrdersPage(props: QueryProps) {
  return <>
    <Heading title="Orders" detail="Inspect customer orders and their status." />
    <Suspense fallback={<Pending />}><OrderData {...props} /></Suspense>
  </>;
}

async function OrderData({ searchParams }: QueryProps) {
  await connection();
  const query = await searchParams;
  const q = searchText(query);
  const status = choose(query.status, ORDER, "all");
  const data = await listOrders(q, status, pageNumber(query));
  return (
    <>
      <SearchForm path="/orders" q={q}>
        <SelectFilter name="status" title="Status" options={ORDER} value={status} />
      </SearchForm>
      {data.rows.length === 0 ? <Empty /> :
        <Table headings={["Order", "Customer", "Product", "Total", "Status", "Created"]}>
          {data.rows.map(({ order: o, productName }) => (
            <tr key={o.id}>
              <td><Link className="wi-link"
                href={"/payments?q=" + encodeURIComponent(o.id)}>{o.id}</Link></td>
              <td>{o.customerName}</td>
              <td>{productName} (x{o.quantity})</td>
              <td>{money(o.totalCents)}</td>
              <td><Status value={o.status} /></td>
              <td>{dateTime(o.createdAt)}</td>
            </tr>
          ))}
        </Table>}
      <Pagination path="/orders" filters={{ q, status }} {...data} />
    </>
  );
}