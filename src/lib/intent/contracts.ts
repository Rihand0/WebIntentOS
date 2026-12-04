import { z } from "zod";
import { can } from "../auth/policy";
import type { Permission, Role } from "../auth/policy";

const paymentId = z.string().regex(/^PAY-\d{1,20}$/);
const reason = z.string().trim().min(3).max(160);
const limit = z.number().int().min(1).max(25).default(10);
const term = z.string().trim().min(1).max(80).optional();
const empty = z.object({}).strict();
const productId = z.string().regex(/^PROD-\d{1,20}$/);
const orderState = z.enum([
  "paid", "pending", "failed", "refunded", "processing",
]);
const paymentState = z.enum([
  "succeeded", "failed", "refunded", "pending",
]);

export const StepSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("overview.get"), args: empty }).strict(),
  z.object({ action: z.literal("products.search"),
    args: z.object({ query: term, limit }).strict() }).strict(),
  z.object({ action: z.literal("products.compare"),
    args: z.object({
      ids: z.array(productId).min(2).max(4),
    }).strict() }).strict(),
  z.object({ action: z.literal("orders.search"),
    args: z.object({
      status: orderState.optional(), limit,
    }).strict() }).strict(),
  z.object({ action: z.literal("payments.search"),
    args: z.object({
      status: paymentState.optional(), limit,
    }).strict() }).strict(),
  z.object({ action: z.literal("payments.detail"),
    args: z.object({ id: paymentId }).strict() }).strict(),
  z.object({ action: z.literal("workspace.navigate"),
    args: z.object({ page: z.enum(["overview", "products",
      "orders", "payments", "reports"]) }).strict() }).strict(),
  z.object({ action: z.literal("payments.diagnose"),
    args: z.object({ id: paymentId }).strict() }).strict(),
  z.object({ action: z.literal("reports.generate"),
    args: z.object({
      days: z.union([z.literal(7), z.literal(30),
        z.literal(90)]),
    }).strict() }).strict(),
  z.object({ action: z.literal("payments.retry"),
    args: z.object({ id: paymentId }).strict() }).strict(),
  z.object({ action: z.literal("payments.refund"),
    args: z.object({ id: paymentId, reason }).strict() }).strict(),
]);
export const PlanSchema = z.object({
  steps: z.array(StepSchema).min(1).max(5),
}).strict();

export type Step = z.infer<typeof StepSchema>;
export type Plan = z.infer<typeof PlanSchema>;
type Meta = {
  permission: Permission;
  risk: "read" | "write";
  title: string;
  example: string;
};

export const catalog: Record<Step["action"], Meta> = {
  "overview.get": { permission: "overview.read", risk: "read",
    title: "Workspace overview", example: "show overview" },
  "products.search": { permission: "products.read", risk: "read",
    title: "Find products", example: "show products" },
  "products.compare": { permission: "products.read", risk: "read",
    title: "Compare products",
    example: "compare PROD-101 and PROD-102" },
  "orders.search": { permission: "orders.read", risk: "read",
    title: "Find orders", example: "show failed orders" },
  "payments.search": { permission: "payments.read", risk: "read",
    title: "Find payments", example: "show failed payments" },
  "payments.detail": { permission: "payments.read", risk: "read",
    title: "Payment details", example: "show payment PAY-1004" },
  "workspace.navigate": { permission: "intent.use", risk: "read",
    title: "Open workspace page", example: "open products" },
  "payments.diagnose": { permission: "payments.read", risk: "read",
    title: "Diagnose payment", example: "diagnose PAY-1004" },
  "reports.generate": { permission: "reports.read", risk: "read",
    title: "Payment report", example: "report last 30 days" },
  "payments.retry": { permission: "payments.retry", risk: "write",
    title: "Simulate payment retry", example: "retry PAY-1004" },
  "payments.refund": { permission: "payments.refund", risk: "write",
    title: "Simulate full refund",
    example: "refund PAY-1001 because duplicate charge" },
};

export class IntentError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Only exact, human-entered mutation commands are permitted.
export function explicitWrite(prompt: string): Step | null {
  const retry = /^retry (?:payment )?(PAY-\d{1,20})$/i
    .exec(prompt.trim());
  if (retry) return StepSchema.parse({
    action: "payments.retry", args: { id: retry[1].toUpperCase() },
     });
  const refund = /^refund (?:payment )?(PAY-\d{1,20}) because (.+)$/i
    .exec(prompt.trim());
  if (!refund) return null;
  const parsed = StepSchema.safeParse({
    action: "payments.refund",
    args: { id: refund[1].toUpperCase(), reason: refund[2].trim() },
  });
  return parsed.success ? parsed.data : null;
}

export function permissionFor(step: Step): Permission {
  if (step.action === "workspace.navigate") {
    const pages = {
      overview: "overview.read", products: "products.read",
      orders: "orders.read", payments: "payments.read", reports: "reports.read",
    } as const;
    return pages[step.args.page];
  }
  return catalog[step.action].permission;
}

export function validatePlan(raw: unknown, role: Role, prompt: string) {
  const parsed = PlanSchema.safeParse(raw);
  if (!parsed.success) throw new IntentError(422, "Invalid plan.");
  const plan = parsed.data;
  for (const step of plan.steps) {
    if (!can(role, permissionFor(step))) {
      throw new IntentError(403, "Your role cannot perform this action.");
    }
    if (step.action === "products.compare" &&
      new Set(step.args.ids).size !== step.args.ids.length) {
      throw new IntentError(422, "Choose distinct product IDs.");
    }
  }
  const writes = plan.steps.filter(s => catalog[s.action].risk === "write");
  if (writes.length) {
    const requested = explicitWrite(prompt);
    if (plan.steps.length !== 1 || !requested ||
      JSON.stringify(writes[0]) !== JSON.stringify(requested)) {
      throw new IntentError(422, "Use an exact single payment command.");
    }
  }
  return plan;
}

export type Cell = string | number | boolean | null;
export type Result = {
  title: string;
  rows: Record<string, Cell>[];
  href?: string;
};
export type RunStatus = "pending" | "completed" | "cancelled" | "failed" | "expired";
export type RunView = {
  id: string;
  prompt: string;
  source: "local" | "gemini" | "fallback";
  status: RunStatus;
  plan: Plan;
  results: Result[] | null;
  error: string | null;
  createdAt: string;
  expiresAt: string;
  events: { event: string; at: string }[];
};