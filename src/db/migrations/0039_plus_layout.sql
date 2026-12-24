-- The order of the parts behind the plus, and the shortcuts across its top.
ALTER TABLE "user_preferences" ADD COLUMN "quick_order" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN "quick_links" text[] DEFAULT '{}' NOT NULL;
