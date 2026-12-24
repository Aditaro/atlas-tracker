-- A voice note can also be added, by hand, to that day's journal entry. Kept so it happens once.
ALTER TABLE "voice_notes" ADD COLUMN "promoted_note_id" uuid REFERENCES "notes"("id") ON DELETE SET NULL;
