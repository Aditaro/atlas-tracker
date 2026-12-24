-- Recipes worth keeping, and a day's totals typed in from another app (HealthifyMe) without logging each food.
CREATE TABLE "recipes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"name" text NOT NULL,
	"ingredients" text DEFAULT '' NOT NULL,
	"method" text DEFAULT '' NOT NULL,
	"link" text,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"servings" integer,
	"minutes" integer,
	"kcal" numeric(10, 2),
	"protein_g" numeric(10, 2),
	"carbs_g" numeric(10, 2),
	"fat_g" numeric(10, 2),
	"favourite" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipes_name_ck" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "recipes_amounts_ck" CHECK (
		("servings" IS NULL OR "servings" > 0) AND ("minutes" IS NULL OR "minutes" > 0)
		AND coalesce("kcal", 0) >= 0 AND coalesce("protein_g", 0) >= 0 AND coalesce("carbs_g", 0) >= 0 AND coalesce("fat_g", 0) >= 0
	)
);--> statement-breakpoint
CREATE INDEX "recipes_user_idx" ON "recipes" USING btree ("user_id");--> statement-breakpoint
CREATE TABLE "macro_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"kcal" numeric(10, 2),
	"protein_g" numeric(10, 2),
	"carbs_g" numeric(10, 2),
	"fat_g" numeric(10, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "macro_days_some_ck" CHECK (coalesce("kcal", "protein_g", "carbs_g", "fat_g") IS NOT NULL),
	CONSTRAINT "macro_days_amounts_ck" CHECK (coalesce("kcal", 0) >= 0 AND coalesce("protein_g", 0) >= 0 AND coalesce("carbs_g", 0) >= 0 AND coalesce("fat_g", 0) >= 0)
);--> statement-breakpoint
CREATE UNIQUE INDEX "macro_days_user_date_uq" ON "macro_days" USING btree ("user_id","date");--> statement-breakpoint
-- A day a habit was deliberately left out (rest, ill, travelling). It neither counts nor breaks the streak.
CREATE TABLE "habit_skips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"habit_id" uuid NOT NULL REFERENCES "habits"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX "habit_skips_habit_date_uq" ON "habit_skips" USING btree ("habit_id","date");--> statement-breakpoint
-- What you chose not to see behind the plus.
ALTER TABLE "user_preferences" ADD COLUMN "quick_hidden" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- Which side of life a habit builds, so each side has a level of its own. Existing ones are guessed from their name.
CREATE TYPE "life_area" AS ENUM('body', 'mind', 'craft', 'life');--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "area" "life_area" DEFAULT 'life' NOT NULL;--> statement-breakpoint
UPDATE "habits" SET "area" = CASE
	WHEN "name" ~* '(gym|walk|steps|run|water|sleep|workout|exercise|stretch|yoga|protein|swim|cycl)' THEN 'body'::life_area
	WHEN "name" ~* '(leetcode|guitar|piano|draw|code|coding|japanese|hindi|language|practi[cs]e)' THEN 'craft'::life_area
	WHEN "name" ~* '(read|meditat|journal|study|learn|revis)' THEN 'mind'::life_area
	ELSE 'life'::life_area END;--> statement-breakpoint
-- A day covered with an earned free day: every habit missed that day is let off.
CREATE TABLE "free_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX "free_days_user_date_uq" ON "free_days" USING btree ("user_id","date");--> statement-breakpoint
-- Real treats you name and price yourself, and each time you took one. The price is kept as it was.
CREATE TABLE "rewards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"name" text NOT NULL,
	"cost" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rewards_cost_ck" CHECK ("cost" > 0)
);--> statement-breakpoint
CREATE INDEX "rewards_user_idx" ON "rewards" USING btree ("user_id");--> statement-breakpoint
CREATE TABLE "reward_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"name" text NOT NULL,
	"cost" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reward_claims_cost_ck" CHECK ("cost" > 0)
);--> statement-breakpoint
CREATE INDEX "reward_claims_user_idx" ON "reward_claims" USING btree ("user_id","created_at");
--> statement-breakpoint
-- A goal with no number, like learning to dunk: dated notes are the record.
CREATE TABLE "goal_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"goal_id" uuid NOT NULL REFERENCES "goals"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goal_notes_body_ck" CHECK (length(btrim("body")) > 0)
);--> statement-breakpoint
CREATE INDEX "goal_notes_goal_date_idx" ON "goal_notes" USING btree ("goal_id","date");--> statement-breakpoint
-- The same for a challenge: a rule you keep by writing something.
ALTER TYPE "challenge_rule_kind" ADD VALUE IF NOT EXISTS 'note';--> statement-breakpoint
-- Reminders for anything you work at, on the days you choose (null = every day).
ALTER TYPE "reminder_kind" ADD VALUE IF NOT EXISTS 'goal';--> statement-breakpoint
ALTER TYPE "reminder_kind" ADD VALUE IF NOT EXISTS 'challenge';--> statement-breakpoint
ALTER TYPE "reminder_kind" ADD VALUE IF NOT EXISTS 'hobby';--> statement-breakpoint
ALTER TYPE "reminder_kind" ADD VALUE IF NOT EXISTS 'measure';--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "goal_id" uuid REFERENCES "goals"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "challenge_id" uuid REFERENCES "challenges"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "hobby_id" uuid REFERENCES "hobbies"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "series_id" uuid REFERENCES "metric_series"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "weekdays" integer[];--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_weekdays_ck" CHECK ("weekdays" IS NULL OR (cardinality("weekdays") BETWEEN 1 AND 7 AND "weekdays" <@ ARRAY[0, 1, 2, 3, 4, 5, 6]));--> statement-breakpoint
ALTER TABLE "reminders" DROP CONSTRAINT "reminders_target_ck";--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_target_ck" CHECK (
	num_nonnulls("habit_id", "task_id", "goal_id", "challenge_id", "hobby_id", "series_id") = CASE WHEN "kind"::text IN ('daily', 'money', 'birthday', 'streak') THEN 0 ELSE 1 END
	AND CASE "kind"::text
		WHEN 'daily' THEN "title" IS NOT NULL AND length(btrim("title")) > 0
		WHEN 'habit' THEN "habit_id" IS NOT NULL
		WHEN 'task' THEN "task_id" IS NOT NULL
		WHEN 'goal' THEN "goal_id" IS NOT NULL
		WHEN 'challenge' THEN "challenge_id" IS NOT NULL
		WHEN 'hobby' THEN "hobby_id" IS NOT NULL
		WHEN 'measure' THEN "series_id" IS NOT NULL
		ELSE true END
);
