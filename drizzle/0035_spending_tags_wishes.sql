-- Tags on money in and out, and a wish list with a monthly amount to put towards it.
ALTER TABLE "transactions" ADD COLUMN "tags" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN "wish_monthly_minor" integer;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "preferences_wish_monthly_ck" CHECK ("wish_monthly_minor" IS NULL OR "wish_monthly_minor" > 0);--> statement-breakpoint
CREATE TABLE "wishes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"name" text NOT NULL,
	"price_minor" integer NOT NULL,
	"saved_minor" integer DEFAULT 0 NOT NULL,
	"want_by" date,
	"category_id" uuid REFERENCES "categories"("id") ON DELETE SET NULL,
	"note" text,
	"sort" integer DEFAULT 0 NOT NULL,
	"transaction_id" uuid REFERENCES "transactions"("id") ON DELETE SET NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wishes_price_ck" CHECK ("price_minor" > 0),
	CONSTRAINT "wishes_saved_ck" CHECK ("saved_minor" >= 0)
);--> statement-breakpoint
CREATE INDEX "wishes_user_idx" ON "wishes" USING btree ("user_id", "sort");
