-- Media log: anime, movies, shows, manga, books, games. Status, dates, rating, comment.
-- Hand-written (snapshot chain broken, see 0008). Rating/date CHECKs are written so
-- that NULL means "not set" deliberately, never accidentally.
CREATE TYPE "public"."media_kind" AS ENUM('anime', 'movie', 'show', 'manga', 'book', 'game', 'other');--> statement-breakpoint
CREATE TYPE "public"."media_status" AS ENUM('planned', 'in_progress', 'completed', 'dropped');--> statement-breakpoint
CREATE TABLE "media_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"kind" "media_kind" NOT NULL,
	"title" text NOT NULL,
	"status" "media_status" DEFAULT 'planned' NOT NULL,
	"progress" text,
	"started_on" date,
	"finished_on" date,
	"rating" smallint,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_title_ck" CHECK (length(btrim("title")) > 0),
	CONSTRAINT "media_rating_ck" CHECK ("rating" IS NULL OR ("rating" >= 1 AND "rating" <= 10)),
	CONSTRAINT "media_dates_ck" CHECK ("started_on" IS NULL OR "finished_on" IS NULL OR "finished_on" >= "started_on")
);--> statement-breakpoint
CREATE INDEX "media_items_user_status_idx" ON "media_items" USING btree ("user_id", "status");
