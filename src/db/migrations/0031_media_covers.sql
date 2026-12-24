-- Media with covers and counted progress, optionally linked to its AniList entry.
ALTER TYPE "media_status" ADD VALUE IF NOT EXISTS 'paused';--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN "anilist_id" integer;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN "cover_file_id" uuid REFERENCES "files"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN "done" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN "total" integer;--> statement-breakpoint
ALTER TABLE "media_items" ADD CONSTRAINT "media_counts_ck" CHECK ("done" >= 0 AND ("total" IS NULL OR "total" > 0));--> statement-breakpoint
CREATE UNIQUE INDEX "media_items_user_anilist_uq" ON "media_items" USING btree ("user_id", "anilist_id") WHERE "anilist_id" IS NOT NULL;
