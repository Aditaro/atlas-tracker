-- Deleting a journal entry archives it, but the archived row still held its day, so
-- no new entry could be written for it. Only live entries are one-per-day.
DROP INDEX "notes_journal_date_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "notes_journal_date_uq" ON "notes" USING btree ("user_id","date") WHERE "notes"."kind" = 'journal' AND "notes"."archived" = false;
