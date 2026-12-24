DROP INDEX "foods_user_name_brand_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "foods_user_name_brand_uq" ON "foods" USING btree ("user_id","name",coalesce("brand", ''));