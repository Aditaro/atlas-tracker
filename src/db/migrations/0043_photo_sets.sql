-- Several things to photograph over time, each its own set (`series`; without a name it is "Everyday"), and candid photos beside them.
ALTER TABLE "daily_photos" ADD COLUMN "candid" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DROP INDEX "daily_photos_user_date_uq";--> statement-breakpoint
-- One photo a day in each set, whatever the capitals. Any number of candid ones.
CREATE UNIQUE INDEX "daily_photos_set_date_uq" ON "daily_photos" USING btree ("user_id","date",lower(coalesce("series", 'Everyday'))) WHERE not "candid";
