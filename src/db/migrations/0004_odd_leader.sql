CREATE TYPE "public"."effort_scale" AS ENUM('rir', 'rpe');--> statement-breakpoint
CREATE TYPE "public"."progression_policy" AS ENUM('off', 'linear', 'greyskull', 'double', 'time');--> statement-breakpoint
CREATE TYPE "public"."set_mode" AS ENUM('reps', 'time', 'cardio');--> statement-breakpoint
CREATE TABLE "plan_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"routine_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "routine_schedule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"weekday" integer NOT NULL,
	"routine_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "body_part" text;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "target_muscle" text;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "secondary_muscles" jsonb;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "instructions" jsonb;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "bodyweight" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "routine_exercises" ADD COLUMN "mode" "set_mode";--> statement-breakpoint
ALTER TABLE "routine_exercises" ADD COLUMN "target_duration_s" integer;--> statement-breakpoint
ALTER TABLE "routine_exercises" ADD COLUMN "target_distance_m" integer;--> statement-breakpoint
ALTER TABLE "routine_exercises" ADD COLUMN "per_side" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "routine_exercises" ADD COLUMN "superset_group" integer;--> statement-breakpoint
ALTER TABLE "routine_exercises" ADD COLUMN "progression_policy" "progression_policy";--> statement-breakpoint
ALTER TABLE "routine_exercises" ADD COLUMN "increment_kg" numeric(8, 3);--> statement-breakpoint
ALTER TABLE "routine_exercises" ADD COLUMN "reps_min" integer;--> statement-breakpoint
ALTER TABLE "routine_exercises" ADD COLUMN "reps_max" integer;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "progression_policy" "progression_policy" DEFAULT 'linear' NOT NULL;--> statement-breakpoint
ALTER TABLE "workout_exercises" ADD COLUMN "target_json" jsonb;--> statement-breakpoint
ALTER TABLE "workout_exercises" ADD COLUMN "superset_group" integer;--> statement-breakpoint
ALTER TABLE "workout_exercises" ADD COLUMN "top_weight_kg" numeric(8, 3);--> statement-breakpoint
ALTER TABLE "workout_exercises" ADD COLUMN "muscle_snapshot_json" jsonb;--> statement-breakpoint
ALTER TABLE "workout_sets" ADD COLUMN "effort_scale" "effort_scale";--> statement-breakpoint
ALTER TABLE "plan_overrides" ADD CONSTRAINT "plan_overrides_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_overrides" ADD CONSTRAINT "plan_overrides_routine_id_routines_id_fk" FOREIGN KEY ("routine_id") REFERENCES "public"."routines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routine_schedule" ADD CONSTRAINT "routine_schedule_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routine_schedule" ADD CONSTRAINT "routine_schedule_routine_id_routines_id_fk" FOREIGN KEY ("routine_id") REFERENCES "public"."routines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "plan_overrides_user_date_uq" ON "plan_overrides" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "plan_overrides_routine_idx" ON "plan_overrides" USING btree ("routine_id");--> statement-breakpoint
CREATE UNIQUE INDEX "routine_schedule_user_weekday_uq" ON "routine_schedule" USING btree ("user_id","weekday");--> statement-breakpoint
CREATE INDEX "routine_schedule_routine_idx" ON "routine_schedule" USING btree ("routine_id");--> statement-breakpoint
CREATE INDEX "exercises_body_part_idx" ON "exercises" USING btree ("body_part");--> statement-breakpoint
CREATE UNIQUE INDEX "exercises_builtin_name_uq" ON "exercises" USING btree ("name") WHERE "exercises"."user_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "exercises_external_id_uq" ON "exercises" USING btree ("external_id");