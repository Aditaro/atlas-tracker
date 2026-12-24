-- Regular money of every kind (salary in, bills, subscriptions and SIPs out), an undo that
-- finds everything one tap created, and a "did I keep the minimum?" check per account and month.
ALTER TABLE "recurring_bills" ADD COLUMN "kind" text DEFAULT 'bill' NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_bills" ADD CONSTRAINT "bills_kind_ck" CHECK ("kind" IN ('bill', 'subscription', 'sip', 'salary'));--> statement-breakpoint
ALTER TABLE "recurring_bills" ADD COLUMN "investment_id" uuid REFERENCES "investments"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "bill_payments" ADD COLUMN "investment_entry_id" uuid REFERENCES "investment_entries"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "keep_minimum_minor" integer;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_keep_minimum_ck" CHECK ("keep_minimum_minor" IS NULL OR "keep_minimum_minor" > 0);--> statement-breakpoint
CREATE TABLE "minimum_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE,
	"month" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "minimum_checks_month_ck" CHECK (extract(day from "month") = 1)
);--> statement-breakpoint
CREATE UNIQUE INDEX "minimum_checks_account_month_uq" ON "minimum_checks" USING btree ("account_id", "month");
