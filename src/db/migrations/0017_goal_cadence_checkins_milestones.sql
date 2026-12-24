-- Goal cadence, weekly check-ins and dated milestones.
--
-- Cadence is an optional "N per week/month" target layered on a goal whose
-- source is counted or summed (habits); the period value is derived at read
-- time like every other goal figure, never stored. A check-in is one private
-- reflection per goal per week (unique, so a retry or an edit updates the same
-- row). Milestones are manual, dated checkpoints.
--
-- Hand-written for the same reason as 0008: the Drizzle snapshot chain has a
-- 0006/0007 parent collision while the journal and SQL files are healthy.
-- Repair for 0015: a CHECK passes when its expression is NULL, so a limit habit
-- with a NULL daily_cap satisfied "daily_cap >= 1". Spell the NULL test out.
ALTER TABLE "habits" DROP CONSTRAINT "habits_limit_cap_ck";--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_limit_cap_ck" CHECK (
	("break_mode" = 'limit' AND "daily_cap" IS NOT NULL AND "daily_cap" >= 1)
	OR ("break_mode" IS DISTINCT FROM 'limit' AND "daily_cap" IS NULL)
);--> statement-breakpoint
CREATE TYPE "public"."goal_cadence" AS ENUM('weekly', 'monthly');--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "cadence" "goal_cadence";--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "cadence_target" numeric(16, 4);--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_cadence_ck" CHECK (
	("cadence" IS NULL AND "cadence_target" IS NULL)
	OR ("cadence" IS NOT NULL AND "cadence_target" IS NOT NULL AND "cadence_target" > 0)
);--> statement-breakpoint
CREATE TABLE "goal_checkins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"goal_id" uuid NOT NULL REFERENCES "goals"("id") ON DELETE CASCADE,
	"week_start" date NOT NULL,
	"confidence" smallint NOT NULL,
	"feeling" text,
	"blockers" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goal_checkins_goal_week_uq" UNIQUE("goal_id","week_start"),
	CONSTRAINT "goal_checkins_confidence_ck" CHECK ("confidence" BETWEEN 1 AND 5)
);--> statement-breakpoint
CREATE INDEX "goal_checkins_week_idx" ON "goal_checkins" USING btree ("week_start");--> statement-breakpoint
CREATE TABLE "goal_milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"goal_id" uuid NOT NULL REFERENCES "goals"("id") ON DELETE CASCADE,
	"title" text NOT NULL,
	"due_on" date NOT NULL,
	"done_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX "goal_milestones_goal_idx" ON "goal_milestones" USING btree ("goal_id","due_on");
