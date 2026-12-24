-- Local-only diagnostics for failures encountered while using the app.
-- Hand-written: the snapshot chain is broken (see 0008 and 0015).
CREATE TABLE "app_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"area" text NOT NULL,
	"message" text NOT NULL,
	"digest" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX "app_log_created_at_idx" ON "app_log" USING btree ("created_at");
