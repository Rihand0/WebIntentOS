import { Suspense } from "react";
import { connection } from "next/server";
import { STOCK } from "@/lib/dashboard/options";
import { choose, pageNumber, searchText } from "@/lib/dashboard/query";
import type { QueryProps } from "@/lib/dashboard/query";
import { listProducts, compareProducts } from "@/lib/repositories/products";
import { money } from "@/lib/dashboard/format";
import { Heading, Pending, Empty, Table, Status } from "@/components/dashboard/ui";
import { SearchForm, SelectFilter, Pagination } from "@/components/dashboard/filters";
import { ProductComparison } from "@/components/dashboard/product-comparison";

export default function ProductsPage(props: QueryProps) {
  return <>
    <Heading title="Products" detail="Browse and compare payment products." />
    <Suspense fallback={<Pending />}><ProductData {...props} /></Suspense>
  </>;
}

async function ProductData({ searchParams }: QueryProps) {
  await connection();
  const query = await searchParams;
  const q = searchText(query);
  const stock = choose(query.stock, STOCK, "all");
  const selected = Array.isArray(query.compare) ? query.compare
    : query.compare ? [query.compare] : [];
  const ids = [...new Set(selected)].filter((id) => /^PROD-\d+$/.test(id));
  const valid = ids.length >= 2 && ids.length <= 3
    && selected.every((id) => /^PROD-\d+$/.test(id));
  const data = await listProducts(q, stock, pageNumber(query));
  const comparison = valid ? await compareProducts(ids) : [];
  return (
    <>
      <SearchForm path="/products" q={q}>
        <SelectFilter name="stock" title="Availability"
          options={STOCK} value={stock} />
      </SearchForm>
      {selected.length > 0 && (!valid || comparison.length !== ids.length)
        && <p className="wi-notice">Select two or three valid products.</p>}
          {valid && comparison.length === ids.length &&
        <ProductComparison rows={comparison} />}
      {data.rows.length === 0 ? <Empty /> :
        <form method="get" action="/products">
          <input type="hidden" name="q" value={q} />
          <input type="hidden" name="stock" value={stock} />
          <input type="hidden" name="page" value={data.page} />
          <Table headings={["Select", "Product", "Category", "Price", "Stock"]}>
            {data.rows.map((p) => (
              <tr key={p.id}>
                <td><input type="checkbox" name="compare" value={p.id}
                  aria-label={"Compare " + p.name}
                  defaultChecked={ids.includes(p.id)} /></td>
                <td><strong>{p.name}</strong><br />{p.id} / {p.sku}</td>
                <td>{p.category}</td><td>{money(p.priceCents)}</td>
                <td><Status value={p.stockStatus} /></td>
              </tr>
            ))}
          </Table>
          <button className="wi-button">Compare selected</button>
        </form>}
      <Pagination path="/products" filters={{ q, stock }} {...data} />
    </>
  );
}