import { explicitWrite, IntentError, PlanSchema } from "./contracts";
import type { Plan } from "./contracts";

export function localPlan(prompt: string): Plan {
  const mutation = explicitWrite(prompt);
  if (mutation) return { steps: [mutation] };
  // Semicolon separates independent read steps; never split a write.
  const steps = prompt.split(";").map(s => {
    const phrase = s.trim();
    let m: RegExpExecArray | null;
    if (/^(show )?overview$/i.test(phrase))
      return { action: "overview.get", args: {} };
    if ((m = /^(?:show|find|search) products(?: matching (.+))?$/i.exec(phrase)))
      return { action: "products.search", args: { query: m[1] } };
    if ((m = /^compare (PROD-\d+) and (PROD-\d+)$/i.exec(phrase)))
      return { action: "products.compare",
        args: { ids: [m[1].toUpperCase(), m[2].toUpperCase()] } };
    if ((m = /^show (?:(paid|pending|failed|refunded|processing) )?orders$/i.exec(phrase)))
      return { action: "orders.search", args: { status: m[1]?.toLowerCase() } };
    if ((m = /^show (?:(succeeded|pending|failed|refunded) )?payments$/i.exec(phrase)))
      return { action: "payments.search", args: { status: m[1]?.toLowerCase() } };
    if ((m = /^show payment (PAY-\d+)$/i.exec(phrase)))
      return { action: "payments.detail", args: { id: m[1].toUpperCase() } };
    if ((m = /^open (overview|products|orders|payments|reports)$/i.exec(phrase)))
      return { action: "workspace.navigate", args: { page: m[1].toLowerCase() } };
    if ((m = /^diagnose (?:payment )?(PAY-\d+)$/i.exec(phrase)))
      return { action: "payments.diagnose", args: { id: m[1].toUpperCase() } };
    if ((m = /^(?:generate )?report last (7|30|90) days$/i.exec(phrase)))
      return { action: "reports.generate", args: { days: Number(m[1]) } };
    throw new IntentError(422,
      "Use a supported example. Separate read steps with semicolons.");
  });
  const parsed = PlanSchema.safeParse({ steps });
  if (!parsed.success) throw new IntentError(422, "Invalid command arguments.");
  return parsed.data;
}