-- Session labels already live in `intention`; this adds optional working notes
-- without rewriting any existing study session or changing its timer facts.
ALTER TABLE "study_sessions" ADD COLUMN "notes" text;
