"use client";

import { useState } from "react";
import type { RunView } from "@/lib/intent/contracts";
import { catalog } from "@/lib/intent/contracts";
import { Results } from "./results";

export function HistoryPanel({ initial }: { initial: RunView[] }) {
  const [runs, setRuns] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() {
    setBusy(true); setMessage("");
    try {
      const res = await fetch("/api/intent/history", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "History unavailable.");
      setRuns(data);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "History unavailable.");
    } finally { setBusy(false); }
  }
  async function cancel(id: string) {
    setBusy(true); setMessage("");
    try {
      const res = await fetch("/api/intent/decision", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision: "cancel" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Cancellation failed.");
      setRuns(old => old.map(r => r.id === id ? data : r));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Cancellation failed.");
    } finally { setBusy(false); }
  }
  return <>
    <div className="wi-heading">
      <h1>Intent history</h1>
      <p>Your latest 25 runs, subject to current role permissions.</p>
    </div>
    <button type="button" className="wi-button" disabled={busy}
      onClick={() => void refresh()}>Refresh history</button>
    {message && <p role="alert" className="wi-intent-error">{message}</p>}
    <div className="wi-history">
      {!runs.length && <p className="wi-muted">No visible runs yet.</p>}
      {runs.map(run => <details className="wi-card" key={run.id}>
        <summary>
          <strong>{run.prompt}</strong>{" "}
          <span className="wi-badge neutral">{run.status}</span>{" "}
            <span className="wi-muted">{run.createdAt.replace("T", " ").replace("Z", " UTC")}</span>
        </summary>
        <p className="wi-muted">ID: {run.id} · Provider: {run.source}</p>
        <p>{run.plan.steps.map(s => catalog[s.action].title).join(" → ")}</p>
        <ol>{run.events.map((event, i) => <li key={i}>
          {event.event} · {event.at.replace("T", " ").replace("Z", " UTC")}
        </li>)}</ol>
        {run.error && <p className="wi-intent-error">{run.error}</p>}
        {run.status === "pending" && <button type="button"
          className="wi-intent-secondary" disabled={busy}
          onClick={() => void cancel(run.id)}>Cancel / close expired plan</button>}
        {run.results && <Results results={run.results} />}
      </details>)}
    </div>
  </>;
}