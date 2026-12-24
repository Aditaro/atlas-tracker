-- Reminders: a time of day attached to a habit, a task, or a free-text daily nudge.
-- Whether one is due is derived at read time (time reached, target not already
-- done); nothing is queued or stored per firing. Hand-written: snapshot chain is
-- broken (see 0008). CHECKs spell out IS NOT NULL because a NULL passes a CHECK.
CREATE TYPE "public"."reminder_kind" AS ENUM('daily', 'habit', 'task');--> statement-breakpoint
CREATE TABLE "reminders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"kind" "reminder_kind" NOT NULL,
	"habit_id" uuid REFERENCES "habits"("id") ON DELETE CASCADE,
	"task_id" uuid REFERENCES "tasks"("id") ON DELETE CASCADE,
	"title" text,
	"time_of_day" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reminders_time_ck" CHECK ("time_of_day" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "reminders_target_ck" CHECK (
		("kind" = 'daily' AND "title" IS NOT NULL AND length(btrim("title")) > 0 AND "habit_id" IS NULL AND "task_id" IS NULL)
		OR ("kind" = 'habit' AND "habit_id" IS NOT NULL AND "task_id" IS NULL)
		OR ("kind" = 'task' AND "task_id" IS NOT NULL AND "habit_id" IS NULL)
	)
);--> statement-breakpoint
CREATE INDEX "reminders_user_idx" ON "reminders" USING btree ("user_id");
