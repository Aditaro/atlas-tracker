-- Typed source pointers make a decision auditable without turning it into a
-- duplicate note. Ownership is checked in the write route because the target
-- is intentionally polymorphic.
CREATE TYPE "public"."decision_link_source_type" AS ENUM('habit', 'metric_series', 'account', 'task', 'note', 'workout');--> statement-breakpoint
CREATE TYPE "public"."decision_link_role" AS ENUM('context', 'action', 'signal');--> statement-breakpoint
CREATE TABLE "decision_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"decision_id" uuid NOT NULL REFERENCES "decisions"("id") ON DELETE CASCADE,
	"source_type" "decision_link_source_type" NOT NULL,
	"source_id" uuid NOT NULL,
	"role" "decision_link_role" DEFAULT 'context' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "decision_links_decision_source_uq" UNIQUE("decision_id","source_type","source_id")
);--> statement-breakpoint
CREATE INDEX "decision_links_decision_idx" ON "decision_links" USING btree ("decision_id");--> statement-breakpoint
CREATE INDEX "decision_links_source_idx" ON "decision_links" USING btree ("source_type","source_id");
