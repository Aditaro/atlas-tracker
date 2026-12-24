-- Automatic reminders (money due, birthdays, keep the streak), and SIPs that count as invested, not spent.
-- The new kinds are compared as text: a value added to an enum can't be used until this migration has committed.
ALTER TYPE "reminder_kind" ADD VALUE IF NOT EXISTS 'money';--> statement-breakpoint
ALTER TYPE "reminder_kind" ADD VALUE IF NOT EXISTS 'birthday';--> statement-breakpoint
ALTER TYPE "reminder_kind" ADD VALUE IF NOT EXISTS 'streak';--> statement-breakpoint
ALTER TABLE "reminders" DROP CONSTRAINT "reminders_target_ck";--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_target_ck" CHECK (
	("kind"::text = 'daily' AND "title" IS NOT NULL AND length(btrim("title")) > 0 AND "habit_id" IS NULL AND "task_id" IS NULL)
	OR ("kind"::text = 'habit' AND "habit_id" IS NOT NULL AND "task_id" IS NULL)
	OR ("kind"::text = 'task' AND "task_id" IS NOT NULL AND "habit_id" IS NULL)
	OR ("kind"::text IN ('money', 'birthday', 'streak') AND "habit_id" IS NULL AND "task_id" IS NULL)
);--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "invested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "transactions" SET "invested" = true WHERE "id" IN (
	SELECT p."transaction_id" FROM "bill_payments" p JOIN "recurring_bills" b ON b."id" = p."bill_id" WHERE b."kind" = 'sip'
);
