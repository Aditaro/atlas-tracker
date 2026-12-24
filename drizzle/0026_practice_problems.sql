-- Per-problem log (LeetCode and the like): title, difficulty, topic, note. The
-- per-day count also feeds the "Problems solved" measure so goals and Stats can
-- follow it (maintained by the API in the same transaction). Hand-written (see 0008).
CREATE TABLE "practice_problems" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"platform" text DEFAULT 'leetcode' NOT NULL,
	"title" text NOT NULL,
	"difficulty" text,
	"topic" text,
	"url" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "problems_title_ck" CHECK (length(btrim("title")) > 0),
	CONSTRAINT "problems_difficulty_ck" CHECK ("difficulty" IS NULL OR "difficulty" IN ('easy', 'medium', 'hard'))
);--> statement-breakpoint
CREATE INDEX "practice_problems_user_date_idx" ON "practice_problems" USING btree ("user_id", "date");
