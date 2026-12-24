-- Study timer presets and durable session state.
--
-- This migration is hand-written because the historical Drizzle snapshot
-- metadata has a parent collision (0006/0007), while the migration journal
-- itself is healthy. Keep it ordinary SQL: the runtime migrator consumes the
-- journal and SQL files, not generated TypeScript types.

CREATE TYPE "public"."study_method" AS ENUM('reading', 'practice', 'retrieval', 'flashcards', 'writing', 'other');--> statement-breakpoint
CREATE TYPE "public"."study_session_status" AS ENUM('running', 'paused', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."study_timer_theme" AS ENUM('timelapse', 'minimal', 'high_contrast');--> statement-breakpoint

CREATE TABLE "study_presets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "name" text NOT NULL,
  "focus_seconds" integer,
  "short_break_seconds" integer,
  "long_break_seconds" integer,
  "cycles_before_long_break" integer,
  "planned_focus_blocks" integer,
  "theme" "study_timer_theme" DEFAULT 'timelapse' NOT NULL,
  "default_method" "study_method",
  "break_reminder" boolean DEFAULT true NOT NULL,
  "archived" boolean DEFAULT false NOT NULL,
  "sort" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "study_presets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action
);--> statement-breakpoint

CREATE TABLE "study_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "preset_id" uuid,
  "task_id" uuid,
  "intention" text NOT NULL,
  "method" "study_method",
  "plan_json" jsonb NOT NULL,
  "status" "study_session_status" DEFAULT 'running' NOT NULL,
  "current_phase_index" integer DEFAULT 0 NOT NULL,
  "phase_started_at" timestamp with time zone,
  "phase_ends_at" timestamp with time zone,
  "paused_remaining_seconds" integer,
  "current_phase_elapsed_seconds" integer DEFAULT 0 NOT NULL,
  "focus_seconds_elapsed" integer DEFAULT 0 NOT NULL,
  "break_seconds_elapsed" integer DEFAULT 0 NOT NULL,
  "pause_count" integer DEFAULT 0 NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "ended_at" timestamp with time zone,
  "end_note" text,
  "checkin_focus" integer,
  "checkin_energy" integer,
  "checkin_next_step" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "study_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "study_sessions_preset_id_study_presets_id_fk" FOREIGN KEY ("preset_id") REFERENCES "public"."study_presets"("id") ON DELETE set null ON UPDATE no action,
  CONSTRAINT "study_sessions_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action
);--> statement-breakpoint

CREATE INDEX "study_presets_user_idx" ON "study_presets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "study_presets_archived_idx" ON "study_presets" USING btree ("user_id", "archived");--> statement-breakpoint
CREATE INDEX "study_sessions_user_started_idx" ON "study_sessions" USING btree ("user_id", "started_at");--> statement-breakpoint
CREATE INDEX "study_sessions_user_status_idx" ON "study_sessions" USING btree ("user_id", "status");--> statement-breakpoint
CREATE INDEX "study_sessions_preset_idx" ON "study_sessions" USING btree ("preset_id");--> statement-breakpoint
CREATE INDEX "study_sessions_task_idx" ON "study_sessions" USING btree ("task_id");--> statement-breakpoint
CREATE UNIQUE INDEX "study_sessions_one_active_per_user_uq" ON "study_sessions" USING btree ("user_id") WHERE "study_sessions"."status" in ('running', 'paused');
