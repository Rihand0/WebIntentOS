import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid, uniqueIndex }
  from "drizzle-orm/pg-core";
import { user } from "./auth";
import type { Plan, Result } from "../../intent/contracts";

export const intentStatus = pgEnum("intent_status", [
  "pending", "completed", "cancelled", "failed", "expired",
]);
export const intentSource = pgEnum("intent_source", [
  "local", "gemini", "fallback",
]);

export const intentRuns = pgTable("intent_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorId: text("actor_id").notNull().references(() => user.id),
  prompt: text("prompt").notNull(),
  source: intentSource("source").notNull(),
  plan: jsonb("plan").$type<Plan>().notNull(),
  status: intentStatus("status").notNull().default("pending"),
  results: jsonb("results").$type<Result[]>(),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}, t => [
  index("intent_runs_actor_created_idx").on(t.actorId, t.createdAt),
]);

export const intentEvents = pgTable("intent_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  runId: uuid("run_id").notNull().references(() => intentRuns.id),
  actorId: text("actor_id").notNull().references(() => user.id),
  event: text("event").notNull(),
  position: integer("position").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("intent_events_run_position_idx").on(t.runId, t.position),
]);