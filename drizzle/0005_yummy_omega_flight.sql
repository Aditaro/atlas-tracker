CREATE TABLE "food_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"food_id" uuid NOT NULL,
	"date" date NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "foods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"brand" text,
	"serving_size" numeric(10, 2) DEFAULT 100 NOT NULL,
	"serving_unit" text DEFAULT 'g' NOT NULL,
	"kcal" numeric(10, 2) NOT NULL,
	"protein_g" numeric(10, 2),
	"carbs_g" numeric(10, 2),
	"fat_g" numeric(10, 2),
	"fibre_g" numeric(10, 2),
	"sugar_g" numeric(10, 2),
	"notes" text,
	"archived" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nutrition_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kcal" numeric(10, 2),
	"protein_g" numeric(10, 2),
	"carbs_g" numeric(10, 2),
	"fat_g" numeric(10, 2),
	"fibre_g" numeric(10, 2),
	"sugar_g" numeric(10, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "food_entries" ADD CONSTRAINT "food_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_entries" ADD CONSTRAINT "food_entries_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nutrition_targets" ADD CONSTRAINT "nutrition_targets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_entries_user_date_idx" ON "food_entries" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "food_entries_food_idx" ON "food_entries" USING btree ("food_id");--> statement-breakpoint
CREATE INDEX "food_entries_date_idx" ON "food_entries" USING btree ("date");--> statement-breakpoint
CREATE INDEX "foods_user_idx" ON "foods" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "foods_archived_idx" ON "foods" USING btree ("user_id","archived");--> statement-breakpoint
CREATE UNIQUE INDEX "foods_user_name_brand_uq" ON "foods" USING btree ("user_id","name","brand");--> statement-breakpoint
CREATE UNIQUE INDEX "nutrition_targets_user_uq" ON "nutrition_targets" USING btree ("user_id");