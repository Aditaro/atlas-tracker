-- Ideas (with a status), hobbies (+ optional session log) and meditation sessions.
-- Hand-written (snapshot chain broken, see 0008). Streaks, totals and weekly
-- frequency are derived at read time. CHECKs spell out NOT NULL where it matters.
CREATE TYPE "public"."idea_status" AS ENUM('raw', 'exploring', 'shelved', 'built');--> statement-breakpoint
CREATE TABLE "ideas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"title" text NOT NULL,
	"body" text,
	"status" "idea_status" DEFAULT 'raw' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ideas_title_ck" CHECK (length(btrim("title")) > 0)
);--> statement-breakpoint
CREATE INDEX "ideas_user_status_idx" ON "ideas" USING btree ("user_id", "status");--> statement-breakpoint
CREATE TABLE "hobbies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"name" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hobbies_name_ck" CHECK (length(btrim("name")) > 0)
);--> statement-breakpoint
CREATE UNIQUE INDEX "hobbies_user_name_uq" ON "hobbies" USING btree ("user_id", lower("name"));--> statement-breakpoint
CREATE TABLE "hobby_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hobby_id" uuid NOT NULL REFERENCES "hobbies"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"minutes" integer,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hobby_sessions_minutes_ck" CHECK ("minutes" IS NULL OR ("minutes" > 0 AND "minutes" <= 1440))
);--> statement-breakpoint
CREATE INDEX "hobby_sessions_hobby_date_idx" ON "hobby_sessions" USING btree ("hobby_id", "date");--> statement-breakpoint
CREATE TABLE "meditation_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"minutes" integer NOT NULL,
	"kind" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meditation_minutes_ck" CHECK ("minutes" > 0 AND "minutes" <= 1440)
);--> statement-breakpoint
CREATE INDEX "meditation_user_date_idx" ON "meditation_sessions" USING btree ("user_id", "date");
