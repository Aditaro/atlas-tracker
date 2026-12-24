-- Files stored IN the database (bytea) so one pg_dump backs up everything and the
-- same code works in the container and in a future embedded-DB desktop app. Blobs
-- live in their own table so no ordinary query can pull them by accident.
-- Daily photo: one per user per day. Voice note: audio + optional typed note/tags,
-- promoted to an idea only by hand. Hand-written (snapshot chain broken, see 0008).
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"kind" text NOT NULL,
	"mime" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_kind_ck" CHECK ("kind" IN ('photo', 'audio')),
	CONSTRAINT "files_size_ck" CHECK ("size_bytes" > 0 AND "size_bytes" <= 30000000)
);--> statement-breakpoint
CREATE TABLE "file_blobs" (
	"file_id" uuid PRIMARY KEY NOT NULL REFERENCES "files"("id") ON DELETE CASCADE,
	"data" bytea NOT NULL
);--> statement-breakpoint
CREATE TABLE "daily_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"file_id" uuid NOT NULL REFERENCES "files"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"series" text,
	"caption" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX "daily_photos_user_date_uq" ON "daily_photos" USING btree ("user_id", "date");--> statement-breakpoint
CREATE TABLE "voice_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"file_id" uuid NOT NULL REFERENCES "files"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"duration_seconds" integer,
	"title" text,
	"note" text,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"promoted_idea_id" uuid REFERENCES "ideas"("id") ON DELETE SET NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voice_duration_ck" CHECK ("duration_seconds" IS NULL OR ("duration_seconds" > 0 AND "duration_seconds" <= 7200))
);--> statement-breakpoint
CREATE INDEX "voice_notes_user_date_idx" ON "voice_notes" USING btree ("user_id", "date");
