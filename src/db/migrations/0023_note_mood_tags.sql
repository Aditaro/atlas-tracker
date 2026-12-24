-- Journal mood/energy (1-5, optional) and free tags on notes. Tags may contain "/"
-- (work/projects) so they double as folders. Hand-written (see 0008).
ALTER TABLE "notes" ADD COLUMN "mood" smallint;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "energy" smallint;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "tags" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_mood_ck" CHECK ("mood" IS NULL OR ("mood" >= 1 AND "mood" <= 5));--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_energy_ck" CHECK ("energy" IS NULL OR ("energy" >= 1 AND "energy" <= 5));--> statement-breakpoint
CREATE INDEX "notes_tags_idx" ON "notes" USING gin ("tags");
