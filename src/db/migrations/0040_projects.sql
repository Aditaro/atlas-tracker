-- Projects get a page of their own: what it is for, a deadline, the day it was finished, and a log.
ALTER TABLE "projects" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "due_on" date;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "finished_on" date;--> statement-breakpoint
-- Tasks could already belong to one; now goals can. Deleting a project never takes them with it.
ALTER TABLE "goals" ADD COLUMN "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX "goals_project_idx" ON "goals" USING btree ("project_id");--> statement-breakpoint
CREATE TABLE "project_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_notes_body_ck" CHECK (length(btrim("body")) > 0)
);--> statement-breakpoint
CREATE INDEX "project_notes_project_date_idx" ON "project_notes" USING btree ("project_id","date");
