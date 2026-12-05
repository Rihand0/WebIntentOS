# WebIntentOS — Intent-Based Web Navigation

WebIntentOS is a Payments and Orders admin dashboard where users type high-level objectives and the platform plans, validates, previews, executes, verifies, and audits the shortest valid workflow directly on live SQLite state and Next.js App Router views.

## Architecture

`Intent -> Planner -> Validator -> Preview -> Executor -> Verifier -> Audit Log`

- **Action Registry** (`src/lib/actions/registry.ts`): 11 typed actions (`search_payments`, `get_payment_detail`, `diagnose_payment_failure`, `retry_payment`, `refund_payment`, `search_orders`, `compare_products`, `generate_report`, `export_report_csv`, `navigate`, `apply_filter`), each with Zod schemas, RBAC roles, risk level, idempotency flag, `execute()`, and `verify()`.
- **Planner & Fallback** (`src/lib/planner/`): Server-only Gemini API planner returning strict JSON `{ steps, clarification }`, supporting step output bindings (`{{step_1.reportId}}`). Falls back to a deterministic rule-based parser if `GEMINI_API_KEY` is missing or the LLM call fails.
- **Validator**: Checks schema, step output references, and role permissions; retries Gemini once with the validation error before asking the user.
- **Preview & Confirmation**: Displays planned steps, risk badges, and RBAC permission blocks prior to running. High-risk actions (`refund_payment`, `retry_payment`) require explicit confirmation.
- **Executor & Verifier** (`src/lib/executor/runner.ts`): Runs steps sequentially via `fetch` SSE streaming, re-checks signed cookie permissions before every step, verifies post-step SQLite state, and pushes UI effects into Zustand.
- **Failure Handling**: Safe idempotent actions retry transient errors up to 2 times; non-idempotent payment actions (`retry_payment`, `refund_payment`) never auto-retry. Includes a UI Failure Injection toggle (`Off`, `Transient`, `Hard`).
- **Role Security**: Roles (`viewer`, `analyst`, `admin`) are stored in an HMAC-SHA256 signed HTTP-only cookie (`webintent_session`); request body roles are never trusted.
- **Audit Log**: Append-only `audit_logs` SQLite table enforced with `BEFORE UPDATE` / `BEFORE DELETE` triggers and viewable on `/history`.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Set `GEMINI_API_KEY` and `GEMINI_MODEL` (optional — the rule-based fallback works out of the box without an API key) and `SESSION_SECRET`.
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:5000](http://localhost:5000).

## Demo & Verification Scripts

Run the demo walkthrough against the running server:
```bash
npm run demo
```

Run the staged verification test suite:
```bash
node scripts/test-stages.mjs
```
