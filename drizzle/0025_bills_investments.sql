-- Recurring bills/subscriptions (paid by creating a normal transaction) and
-- investments (contributions + value snapshots, kept apart from accounts).
-- Hand-written (see 0008). Whether a bill is due is derived from bill_payments.
CREATE TABLE "recurring_bills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE,
	"category_id" uuid REFERENCES "categories"("id") ON DELETE SET NULL,
	"name" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"cadence" text NOT NULL,
	"day_of_month" smallint NOT NULL,
	"month_of_year" smallint,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bills_name_ck" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "bills_amount_ck" CHECK ("amount_minor" > 0),
	CONSTRAINT "bills_day_ck" CHECK ("day_of_month" >= 1 AND "day_of_month" <= 31),
	CONSTRAINT "bills_cadence_ck" CHECK (
		("cadence" = 'monthly' AND "month_of_year" IS NULL)
		OR ("cadence" = 'yearly' AND "month_of_year" IS NOT NULL AND "month_of_year" >= 1 AND "month_of_year" <= 12)
	)
);--> statement-breakpoint
CREATE INDEX "recurring_bills_user_idx" ON "recurring_bills" USING btree ("user_id");--> statement-breakpoint
CREATE TABLE "bill_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bill_id" uuid NOT NULL REFERENCES "recurring_bills"("id") ON DELETE CASCADE,
	"due_on" date NOT NULL,
	"transaction_id" uuid REFERENCES "transactions"("id") ON DELETE SET NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX "bill_payments_bill_due_uq" ON "bill_payments" USING btree ("bill_id", "due_on");--> statement-breakpoint
CREATE TABLE "investments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "investments_name_ck" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "investments_kind_ck" CHECK ("kind" IN ('sip', 'stock', 'fund', 'deposit', 'other'))
);--> statement-breakpoint
CREATE UNIQUE INDEX "investments_user_name_uq" ON "investments" USING btree ("user_id", lower("name"));--> statement-breakpoint
CREATE TABLE "investment_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investment_id" uuid NOT NULL REFERENCES "investments"("id") ON DELETE CASCADE,
	"date" date NOT NULL,
	"kind" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inv_entry_ck" CHECK (
		("kind" = 'contribution' AND "amount_minor" <> 0)
		OR ("kind" = 'valuation' AND "amount_minor" >= 0)
	)
);--> statement-breakpoint
CREATE INDEX "investment_entries_inv_date_idx" ON "investment_entries" USING btree ("investment_id", "date");
