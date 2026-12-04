"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Role } from "@/lib/auth/policy";
import { can } from "@/lib/auth/policy";
import { catalog } from "@/lib/intent/contracts";
import type { RunView } from "@/lib/intent/contracts";
import { Results } from "./results";

async function post(path: string, body: object): Promise<RunView> {
  const response = await fetch("/api/intent/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Request failed.");
  return data as RunView;
}

export function IntentConsole({ role, initialPrompt = "" }: {
  role: Role; initialPrompt?: string;
}) {
  const router = useRouter();
  const [prompt, setPrompt] = useState(initialPrompt);
  const [run, setRun] = useState<RunView | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const pending = run?.status === "pending";
  const write = run?.plan.steps.some(s => catalog[s.action].risk === "write");
  const examples = Object.values(catalog).filter(m => can(role, m.permission));

  async function propose() {
    if (busy || pending) return;
    setBusy(true);
    setMessage("");
    setRun(null);
    setConfirmed(false);
    try { setRun(await post("plan", { prompt })); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Planning failed."); }
    finally { setBusy(false); }
  }
  async function decide(decision: "execute" | "cancel") {
    if (!run || !pending || busy ||
      (decision === "execute" && write && !confirmed)) return;
    setBusy(true);
    setMessage("");
    try {
      const next = await post("decision", { id: run.id, decision });
      setRun(next);
      setConfirmed(false);
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed. Check history.");
    } finally { setBusy(false); }
  }

  return <>
    <div className="wi-heading">
      <h1>Intent workspace</h1>
      <p>Describe your operation, review the steps, then approve execution.</p>
    </div>
    <section className="wi-card wi-intent-card">
      <form onSubmit={e => { e.preventDefault(); void propose(); }}>
        <label htmlFor="intent-input" className="wi-intent-label">Your intent</label>
        <textarea id="intent-input" value={prompt}
          onChange={e => setPrompt(e.target.value)} maxLength={500}
          rows={3} disabled={busy || pending}
          placeholder="show failed payments; diagnose PAY-1004" required />
        <p className="wi-muted">{prompt.length}/500 · Synthetic data only.
          Never enter passwords, card details or real customer data.</p>
        <button type="submit" className="wi-button"
          disabled={busy || pending || prompt.trim().length < 3}>
          {busy && !run ? "Planning…" : "Generate plan"}
        </button>
      </form>
      <div className="wi-intent-examples">
        {examples.map(m => <button key={m.example} type="button"
          className="wi-intent-secondary" disabled={busy || pending}
          onClick={() => setPrompt(m.example)}>{m.example}</button>)}
      </div>
      {message && <p className="wi-intent-error" role="alert">{message}</p>}
    </section>
    {run && <>
      <section className="wi-card" aria-live="polite">
        <div className="wi-intent-row">
          <h2>Execution plan</h2>
          <span className="wi-badge neutral">{run.status}</span>
        </div>
        <p className="wi-muted">Planner: {run.source} · Expires: {new Date(run.expiresAt).toLocaleString()}</p>
        <ol className="wi-intent-steps">
          {run.plan.steps.map((step, i) => <li key={i}>
            <span className="wi-muted">Step {i + 1} · </span>
            <strong>{catalog[step.action].title}</strong>
             <span className="wi-badge neutral">{catalog[step.action].risk}</span>
            <pre>{JSON.stringify(step.args, null, 2)}</pre>
          </li>)}
        </ol>
        {pending && <>
          {write && <label className="wi-intent-warning">
            <input type="checkbox" checked={confirmed} disabled={busy}
              onChange={e => setConfirmed(e.target.checked)} />
            I approve this simulated payment change to the exact ID above.
            No real money will move.
          </label>}
          <div className="wi-intent-row">
            <button className="wi-button" type="button"
              disabled={busy || Boolean(write && !confirmed)}
              onClick={() => void decide("execute")}>
              {busy ? "Working…" : write ? "Approve simulated change" : "Run plan"}
            </button>
            <button className="wi-intent-secondary" type="button"
              disabled={busy} onClick={() => void decide("cancel")}>Cancel plan</button>
          </div>
        </>}
        {run.error && <p className="wi-intent-error" role="alert">{run.error}</p>}
        <p className="wi-muted">Audit reference: {run.id}</p>
        <Link href="/history" className="wi-link">Open history and audit trail</Link>
      </section>
      {run.results && <Results results={run.results} />}
    </>}
  </>;
}