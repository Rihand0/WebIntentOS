CREATE TYPE "public"."intent_source" AS ENUM('local', 'gemini', 'fallback');--> statement-breakpoint
CREATE TYPE "public"."intent_status" AS ENUM('pending', 'completed', 'cancelled', 'failed', 'expired');--> statement-breakpoint
CREATE TABLE "intent_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"event" text NOT NULL,
	"position" integer NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "intent_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" text NOT NULL,
	"prompt" text NOT NULL,
	"source" "intent_source" NOT NULL,
	"plan" jsonb NOT NULL,
	"status" "intent_status" DEFAULT 'pending' NOT NULL,
	"results" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "intent_events" ADD CONSTRAINT "intent_events_run_id_intent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."intent_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intent_events" ADD CONSTRAINT "intent_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intent_runs" ADD CONSTRAINT "intent_runs_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "intent_events_run_position_idx" ON "intent_events" USING btree ("run_id","position");--> statement-breakpoint
CREATE INDEX "intent_runs_actor_created_idx" ON "intent_runs" USING btree ("actor_id","created_at");