CREATE TYPE "public"."app_theme" AS ENUM('system', 'light', 'dark');--> statement-breakpoint
CREATE TABLE "user_preferences" (
  "user_id" uuid PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "theme" "app_theme" DEFAULT 'system' NOT NULL,
  "week_starts_on" integer DEFAULT 1 NOT NULL CHECK ("week_starts_on" BETWEEN 0 AND 6),
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
