import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { intentRuns, intentEvents, user } from "@/lib/db/schema";
import { can, isRole } from "@/lib/auth/policy";
import type { Actor } from "@/lib/auth/policy";
import { buildPlan } from "./planner";
import { IntentError, permissionFor, PlanSchema, validatePlan } from "./contracts";
import type { Result, RunStatus, RunView } from "./contracts";
import { executeStep } from "./actions";
import type { Tx } from "./actions";

type Row = typeof intentRuns.$inferSelect;
type Event = typeof intentEvents.$inferSelect;

function view(row: Row, events: Event[]): RunView {
  return {
    id: row.id, prompt: row.prompt, source: row.source,
    plan: row.plan, status: row.status, results: row.results,
    error: row.error, createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    events: events.map(e => ({ event: e.event, at: e.at.toISOString() })),
  };
}

async function trail(tx: Tx, id: string) {
  return tx.select().from(intentEvents).where(eq(intentEvents.runId, id))
    .orderBy(intentEvents.position);
}

async function addEvent(tx: Tx, row: Row, event: string, position: number) {
  await tx.insert(intentEvents).values({
    runId: row.id, actorId: row.actorId, event, position, at: new Date(),
  });
}

export async function createRun(actor: Actor, prompt: string) {
  const { plan, source } = await buildPlan(prompt, actor.role);
  return getDb().transaction(async tx => {
    const [row] = await tx.insert(intentRuns).values({
      actorId: actor.id, prompt, plan, source,
      expiresAt: new Date(Date.now() + 10 * 60_000),
    }).returning();
    await addEvent(tx, row, "planned", 1);
    return view(row, await trail(tx, row.id));
  });
}
export async function decideRun(actor: Actor, id: string,
  decision: "execute" | "cancel") {
  return getDb().transaction(async tx => {
    const [row] = await tx.select().from(intentRuns)
      .where(and(eq(intentRuns.id, id), eq(intentRuns.actorId, actor.id)))
      .for("update");
    if (!row) throw new IntentError(404, "Run not found.");
    // Lock live role during execution, rather than trusting the old plan.
    const [current] = await tx.select({ role: user.role }).from(user)
      .where(eq(user.id, actor.id)).for("share");
    if (!current || !isRole(current.role))
      throw new IntentError(403, "Account unavailable.");
    const plan = validatePlan(row.plan, current.role, row.prompt);
    // Replays return the already recorded result, never rerun.
    if (row.status !== "pending") return view(row, await trail(tx, id));

    let status: RunStatus;
    let results: Result[] | null = null;
    let error: string | null = null;
    if (row.expiresAt.getTime() <= Date.now()) {
      status = "expired";
      error = "Approval expired. Generate a new plan.";
    } else if (decision === "cancel") {
      status = "cancelled";
    } else {
      await addEvent(tx, row, "approved", 2);
      try {
        // A nested transaction is a savepoint: a failed step rolls back
        // business changes, while the outer transaction can log failure.
        results = await tx.transaction(async sp => {
          const output: Result[] = [];
          for (const step of plan.steps)
            output.push(await executeStep(sp, step));
          return output;
        });
        status = "completed";
      } catch (cause) {
        status = "failed";
        error = cause instanceof IntentError ? cause.message
          : "Execution failed. No changes committed.";
        if (!(cause instanceof IntentError))
          console.error("Intent execution failure", row.id);
      }
    }
    const [finished] = await tx.update(intentRuns).set({
      status, results, error, finishedAt: new Date(),
    }).where(eq(intentRuns.id, id)).returning();
    await addEvent(tx, finished, status,
      status === "completed" || status === "failed" ? 3 : 2);
    return view(finished, await trail(tx, id));
  });
}
export async function history(actor: Actor): Promise<RunView[]> {
  const db = getDb();
  const rows = await db.select().from(intentRuns)
    .where(eq(intentRuns.actorId, actor.id))
    .orderBy(desc(intentRuns.createdAt), intentRuns.id).limit(25);
  // Do not expose older privileged results after a role downgrade.
  const visible = rows.filter(r => {
    const parsed = PlanSchema.safeParse(r.plan);
    return parsed.success && parsed.data.steps.every(s =>
      can(actor.role, permissionFor(s)));
  });
  if (!visible.length) return [];
  const events = await db.select().from(intentEvents)
    .where(inArray(intentEvents.runId, visible.map(r => r.id)))
    .orderBy(intentEvents.position);
  return visible.map(r => view(r, events.filter(e => e.runId === r.id)));
}