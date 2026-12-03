import type { ReactNode } from "react";
import { label } from "@/lib/dashboard/format";

export function Heading({ title, detail }: {
  title: string; detail: string;
}) {
  return (
    <header className="wi-heading">
      <h1>{title}</h1><p>{detail}</p>
    </header>
  );
}

export function Stat({ title, value }: {
  title: string; value: string | number;
}) {
  return (
    <div className="wi-card wi-stat">
      <p>{title}</p><strong>{value}</strong>
    </div>
  );
}

export function Status({ value }: { value: string }) {
  const tone = ["paid", "succeeded", "in_stock"].includes(value)
    ? "good" : value === "failed" ? "bad" : "neutral";
  return <span className={"wi-badge " + tone}>{label(value)}</span>;
}

export function Table({ headings, children }: {
  headings: string[]; children: ReactNode;
}) {
  return (
    <div className="wi-card wi-table-scroll">
      <table className="wi-table">
        <thead><tr>{headings.map((h) => (
          <th key={h} scope="col">{h}</th>
        ))}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Empty({ message = "No matching records." }: {
  message?: string;
}) {
  return <p className="wi-card">{message}</p>;
}

export function Pending() {
  return <div className="wi-card" role="status">Loading data...</div>;
}