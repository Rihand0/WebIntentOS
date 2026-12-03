import type { Product } from "@/lib/db/schema";
import { money } from "@/lib/dashboard/format";
import { Table, Status } from "./ui";

export function ProductComparison({ rows }: { rows: Product[] }) {
  const fields: [string, (p: Product) => string][] = [
    ["Price", (p) => money(p.priceCents)],
    ["Fee", (p) => (p.feeRateBps / 100).toFixed(2) + "%"],
    ["Settlement", (p) => p.settlementHours + " hours"],
    ["Uptime SLA", (p) => p.uptimeSla],
    ["Currencies", (p) => p.supportedCurrencies],
    ["Fraud protection", (p) => p.fraudProtectionTier],
  ];

  return (
    <section>
      <h2 className="wi-heading">Product comparison</h2>
      <Table headings={["Attribute", ...rows.map((p) => p.id)]}>
        <tr><td>Product</td>{rows.map((p) => (
          <td key={p.id}><strong>{p.name}</strong></td>
        ))}</tr>
        {fields.map(([name, getValue]) => (
          <tr key={name}><td>{name}</td>{rows.map((p) => (
            <td key={p.id}>{getValue(p)}</td>
          ))}</tr>
        ))}
        <tr><td>Availability</td>{rows.map((p) => (
          <td key={p.id}><Status value={p.stockStatus} /></td>
        ))}</tr>
      </Table>
    </section>
  );
}