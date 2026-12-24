-- Break habits: a habit is either built (default, existing behaviour) or broken,
-- and a broken habit is either quit outright or limited to a daily cap. Slips are
-- their own table so they can never be mistaken for XP-bearing habit_logs.
--
-- Hand-written for the same reason as 0008: the Drizzle snapshot chain has a
-- 0006/0007 parent collision, while the journal and SQL files are healthy.
CREATE TYPE "public"."habit_kind" AS ENUM('build', 'break');--> statement-breakpoint
CREATE TYPE "public"."habit_break_mode" AS ENUM('quit', 'limit');--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "kind" "habit_kind" DEFAULT 'build' NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "break_mode" "habit_break_mode";--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "daily_cap" integer;--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_break_fields_ck" CHECK (
	("kind" = 'break' AND "break_mode" IS NOT NULL)
	OR ("kind" = 'build' AND "break_mode" IS NULL AND "daily_cap" IS NULL)
);--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_limit_cap_ck" CHECK (
	("break_mode" = 'limit' AND "daily_cap" >= 1)
	OR ("break_mode" IS DISTINCT FROM 'limit' AND "daily_cap" IS NULL)
);--> statement-breakpoint
CREATE TABLE "habit_slips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"habit_id" uuid NOT NULL REFERENCES "habits"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"note" text NOT NULL,
	"trigger" text,
	"mood" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX "habit_slips_habit_date_idx" ON "habit_slips" USING btree ("habit_id","date");
