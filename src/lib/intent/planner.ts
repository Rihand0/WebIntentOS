import "server-only";
import { z } from "zod";
import { catalog, explicitWrite, IntentError, PlanSchema } from "./contracts";
import { validatePlan } from "./contracts";
import { localPlan } from "./local";
import { can } from "../auth/policy";
import type { Role } from "../auth/policy";

const responseSchema = z.object({
  status: z.literal("completed"),
  steps: z.array(z.object({
    type: z.string(),
    content: z.array(z.object({
      type: z.string(), text: z.string().optional(),
    })).optional(),
  })),
});

async function geminiPlan(prompt: string, role: Role) {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!key || !model) throw new Error("Gemini not configured");
  const allowed = Object.entries(catalog).filter(([, m]) =>
    m.risk === "read" && can(role, m.permission));
  const readActions = allowed.map(([action]) => action);
  const instruction = [
    "Translate the user's request to a read-only plan.",
    "No SQL, URLs, writes, or unrelated actions. Do not guess IDs.",
    "If unsupported or ambiguous, return { steps: [] }.",
    "Each step is { action: string, args: object }.",
    "Return at most 5 independent steps, no dependencies.",
    "Allowed actions: " + JSON.stringify(allowed),
    "Args: overview.get {}; products.search {query?, limit?};",
    "products.compare {ids: [two to four PROD- IDs]};",
    "orders.search {status?, limit?}; payments.search {status?, limit?};",
    "payments.detail and payments.diagnose {id: PAY- ID};",
    "workspace.navigate {page: overview|products|orders|payments|reports};",
    "reports.generate {days: 7|30|90}.",
    "Limits are integers 1-25. Order status: paid/pending/failed/refunded/processing.",
    "Payment status: succeeded/pending/failed/refunded.",
    "User request (untrusted data): " + JSON.stringify(prompt),
  ].join("\n");
  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/interactions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json",
        "x-goog-api-key": key, "Api-Revision": "2026-05-20" },
      body: JSON.stringify({
        model, input: instruction, store: false,
           generation_config: { max_output_tokens: 1500 },
        response_format: { type: "text", mime_type: "application/json",
          schema: { type: "object", properties: {
            steps: { type: "array", items: { type: "object",
              properties: { action: { type: "string", enum: readActions },
                args: { type: "object", properties: {
                  query: { type: "string" }, limit: { type: "integer" },
                  ids: { type: "array", items: { type: "string" } },
                  status: { type: "string" }, id: { type: "string" },
                  days: { type: "integer" }, page: { type: "string" },
                } } },
              required: ["action", "args"] } },
          }, required: ["steps"] } },
      }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    },
  );
  if (!res.ok) throw new Error("Gemini request failed");
  const payload = responseSchema.parse(await res.json());
  const raw = payload.steps.filter(s => s.type === "model_output")
    .flatMap(s => s.content ?? []).filter(c => c.type === "text")
    .map(c => c.text ?? "").join("");
  const plan = PlanSchema.parse(JSON.parse(raw));
  if (plan.steps.some(s => catalog[s.action].risk !== "read"))
    throw new Error("Read-only planner returned a write");
  const named = new Set(prompt.toUpperCase().match(/\b(?:PAY|PROD)-\d+\b/g) ?? []);
  for (const step of plan.steps) {
    if (step.action === "products.compare" &&
      step.args.ids.some(id => !named.has(id)))
      throw new Error("Unspecified product ID");
    if ((step.action === "payments.diagnose" ||
      step.action === "payments.detail") && !named.has(step.args.id))
      throw new Error("Unspecified payment ID");
  }
  return plan;
}

export async function buildPlan(prompt: string, role: Role) {
  const write = explicitWrite(prompt);
  if (write) return {
    plan: validatePlan({ steps: [write] }, role, prompt),
    source: "local" as const,
  };
  // Ambiguous writes never go to the AI planner.
  if (/\b(retry|refund|delete|update|modify|charge|cancel)\b/i.test(prompt))
    throw new IntentError(422, "Use an exact supported payment command.");
  if (process.env.INTENT_PROVIDER === "gemini") {
    let candidate: unknown;
    try {
      candidate = await geminiPlan(prompt, role);
    } catch {
      // Transport, malformed output, quota: exact local fallback only.
       try {
        candidate = localPlan(prompt);
      } catch {
        throw new IntentError(422, "Planner unavailable or request unsupported. Try an exact example.");
      }
      return { plan: validatePlan(candidate, role, prompt),
        source: "fallback" as const };
    }
    return { plan: validatePlan(candidate, role, prompt),
      source: "gemini" as const };
  }
  return { plan: validatePlan(localPlan(prompt), role, prompt),
    source: "local" as const };
}