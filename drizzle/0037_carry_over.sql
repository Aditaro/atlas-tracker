-- Keep each habit's XP in its own area after the habit is permanently deleted.
ALTER TABLE "xp_events" ADD COLUMN "area" "life_area";--> statement-breakpoint

-- Decisions keep their ids and dates as ordinary notes. Reusing the id makes this carry-over a no-op on replay.
INSERT INTO "notes" ("id", "user_id", "title", "body_md", "kind", "date", "created_at", "updated_at")
SELECT
  d."id",
  d."user_id",
  d."question",
  concat_ws(
    E'\n\n',
    CASE WHEN btrim(d."choice") <> '' THEN '## Choice' || E'\n\n' || d."choice" END,
    CASE WHEN nullif(btrim(d."context"), '') IS NOT NULL THEN '## Background' || E'\n\n' || d."context" END,
    CASE WHEN nullif(btrim(d."rationale"), '') IS NOT NULL THEN '## Reason' || E'\n\n' || d."rationale" END,
    CASE WHEN nullif(btrim(d."assumptions"), '') IS NOT NULL THEN '## Assumed' || E'\n\n' || d."assumptions" END,
    CASE WHEN nullif(btrim(d."expected_outcome"), '') IS NOT NULL THEN '## Expected result' || E'\n\n' || d."expected_outcome" END,
    reviews."body"
  ),
  'note',
  d."decided_on",
  d."created_at",
  d."updated_at"
FROM "decisions" d
LEFT JOIN LATERAL (
  SELECT string_agg(
    concat_ws(
      E'\n\n',
      '## Review ' || r."reviewed_on"::text,
      'Outcome: ' || replace(r."outcome"::text, '_', ' '),
      nullif(btrim(r."what_happened"), ''),
      CASE WHEN nullif(btrim(r."next_change"), '') IS NOT NULL THEN 'Next change: ' || r."next_change" END
    ),
    E'\n\n' ORDER BY r."reviewed_on", r."created_at"
  ) AS "body"
  FROM "decision_reviews" r
  WHERE r."decision_id" = d."id"
) reviews ON true
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint

-- Carry exact counts out of the old progress text. Other wording is left untouched.
WITH "parsed" AS (
  SELECT
    "id",
    "total" AS "old_total",
    (regexp_match("progress", '^[[:space:]]*(?:(?:ep|episode|ch|chapter)[[:space:]]+)?([0-9]+)(?:[[:space:]]*/[[:space:]]*([0-9]+))?[[:space:]]*$', 'i'))[1]::numeric AS "new_done",
    (regexp_match("progress", '^[[:space:]]*(?:(?:ep|episode|ch|chapter)[[:space:]]+)?([0-9]+)(?:[[:space:]]*/[[:space:]]*([0-9]+))?[[:space:]]*$', 'i'))[2]::numeric AS "new_total"
  FROM "media_items"
  WHERE "done" = 0
    AND "kind" IN ('anime', 'show', 'manga', 'book')
    AND "progress" ~* '^[[:space:]]*(?:(?:ep|episode|ch|chapter)[[:space:]]+)?([0-9]+)(?:[[:space:]]*/[[:space:]]*([0-9]+))?[[:space:]]*$'
), "bounded" AS (
  SELECT * FROM "parsed"
  WHERE "new_done" <= 2147483647
    AND ("new_total" IS NULL OR "new_total" BETWEEN 1 AND 2147483647)
)
UPDATE "media_items" m
SET
  "done" = least(p."new_done", coalesce(p."new_total", p."old_total", p."new_done"))::integer,
  "total" = coalesce(p."old_total", p."new_total")::integer
FROM "bounded" p
WHERE m."id" = p."id";
