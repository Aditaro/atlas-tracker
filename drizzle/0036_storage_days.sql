-- Finished things leave the everyday screens after this many days; 0 means never.
ALTER TABLE "user_preferences" ADD COLUMN "storage_days" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "preferences_storage_days_ck" CHECK ("storage_days" IN (7, 14, 30, 90, 0));
