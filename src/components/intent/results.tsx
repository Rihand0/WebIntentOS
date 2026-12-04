"use client";

import Link from "next/link";
import type { Result } from "@/lib/intent/contracts";
import { resultCsv } from "@/lib/intent/csv";

function download(result: Result) {
  const blob = new Blob(["\uFEFF", resultCsv(result)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "webintentos-result.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Results({ results }: { results: Result[] }) {
  return <>{results.map((result, i) => {
    const keys = [...new Set(result.rows.flatMap(row => Object.keys(row)))];
    return <section className="wi-card" key={i}>
      <div className="wi-intent-row">
        <h2>{result.title}</h2>
        <button className="wi-intent-secondary" type="button"
          disabled={!keys.length} onClick={() => download(result)}>Export CSV</button>
      </div>
      {result.href && <p><Link className="wi-link" href={result.href}>
        Open dashboard view</Link></p>}
      {keys.length ? <div className="wi-table-scroll" tabIndex={0}
        aria-label={result.title + " results"}>
        <table className="wi-table">
          <thead><tr>{keys.map(k => <th key={k} scope="col">{k}</th>)}</tr></thead>
          <tbody>{result.rows.map((row, j) => <tr key={j}>
            {keys.map(k => <td key={k}>{String(row[k] ?? "—")}</td>)}
          </tr>)}</tbody>
        </table>
      </div> : result.title === "Open workspace page" ? null : <p className="wi-muted">No matching rows.</p>}
    </section>;
  })}</>;
}