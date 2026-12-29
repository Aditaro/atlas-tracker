-- The story: which one you follow (null until you choose, 'off' if you'd rather not), and each chapter you have opened.
ALTER TABLE "user_preferences" ADD COLUMN "story" text;--> statement-breakpoint
-- Whether Atlas takes on the colours and movement of that story.
ALTER TABLE "user_preferences" ADD COLUMN "story_look" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE TABLE "story_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"story" text NOT NULL,
	"step" integer NOT NULL,
	"opened_on" date NOT NULL,
	"won_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "story_steps_step_ck" CHECK ("step" > 0)
);--> statement-breakpoint
CREATE UNIQUE INDEX "story_steps_uq" ON "story_steps" USING btree ("user_id","story","step");
