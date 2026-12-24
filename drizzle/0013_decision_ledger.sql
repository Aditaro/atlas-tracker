-- Decisions are reflection records, not calendar activity. Reviews are
-- append-only so the original rationale and every later observation survive.
CREATE TYPE "public"."decision_status" AS ENUM('active', 'reviewed', 'archived');--> statement-breakpoint
CREATE TYPE "public"."decision_review_outcome" AS ENUM('helpful', 'mixed', 'not_helpful', 'too_early');--> statement-breakpoint
CREATE TABLE "decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"question" text NOT NULL,
	"choice" text NOT NULL,
	"context" text,
	"rationale" text,
	"assumptions" text,
	"expected_outcome" text,
	"decided_on" date NOT NULL,
	"review_due_on" date,
	"status" "decision_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "decision_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"decision_id" uuid NOT NULL REFERENCES "decisions"("id") ON DELETE CASCADE,
	"reviewed_on" date NOT NULL,
	"outcome" "decision_review_outcome" NOT NULL,
	"what_happened" text NOT NULL,
	"next_change" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX "decisions_user_idx" ON "decisions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "decisions_status_idx" ON "decisions" USING btree ("user_id", "status");--> statement-breakpoint
CREATE INDEX "decisions_review_due_idx" ON "decisions" USING btree ("user_id", "review_due_on");--> statement-breakpoint
CREATE INDEX "decisions_decided_on_idx" ON "decisions" USING btree ("user_id", "decided_on");--> statement-breakpoint
CREATE INDEX "decision_reviews_decision_idx" ON "decision_reviews" USING btree ("decision_id");--> statement-breakpoint
CREATE INDEX "decision_reviews_reviewed_on_idx" ON "decision_reviews" USING btree ("reviewed_on");
