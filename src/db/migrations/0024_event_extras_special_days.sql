-- Calendar extras kept deliberately simple: who an event was with (plain text),
-- an optional 1-5 rating for outings, photos on an event, and yearly birthdays /
-- anniversaries as their own small table (no recurrence engine, nothing added to
-- the calendar_items view). Hand-written (see 0008).
ALTER TABLE "events" ADD COLUMN "with_whom" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "rating" smallint;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_rating_ck" CHECK ("rating" IS NULL OR ("rating" >= 1 AND "rating" <= 5));--> statement-breakpoint
CREATE TABLE "event_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE CASCADE,
	"file_id" uuid NOT NULL REFERENCES "files"("id") ON DELETE CASCADE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX "event_photos_event_idx" ON "event_photos" USING btree ("event_id");--> statement-breakpoint
CREATE TABLE "special_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"month" smallint NOT NULL,
	"day" smallint NOT NULL,
	"year" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "special_days_kind_ck" CHECK ("kind" IN ('birthday', 'anniversary')),
	CONSTRAINT "special_days_name_ck" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "special_days_md_ck" CHECK ("month" >= 1 AND "month" <= 12 AND "day" >= 1 AND "day" <= 31),
	CONSTRAINT "special_days_year_ck" CHECK ("year" IS NULL OR ("year" >= 1900 AND "year" <= 2200))
);--> statement-breakpoint
CREATE UNIQUE INDEX "special_days_user_kind_name_uq" ON "special_days" USING btree ("user_id", "kind", lower("name"));
