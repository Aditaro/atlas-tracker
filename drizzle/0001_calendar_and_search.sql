-- Hand-written migration: the two things drizzle-kit cannot express.
--
--   1. notes.search_vector — a GENERATED ALWAYS AS ... STORED tsvector column
--      plus its GIN index.
--   2. calendar_items — the union view that is the app's single date axis.
--
-- Both are declared in TypeScript only as documentation: `notesSearchVector`
-- in src/db/schema/notes.ts and `calendarItems` (a `.existing()` pgView) in
-- src/db/schema/calendar.ts. Neither is in the drizzle snapshot, so
-- `drizzle-kit generate` will never try to drop or recreate them — but that
-- also means CHANGING either one is a new hand-written migration, not a
-- regenerate.

-- 1. ---------------------------------------------------------- full-text ---
-- 'english' is passed as an explicit regconfig so the expression is IMMUTABLE,
-- which a generated column requires. Title outranks body via setweight.
ALTER TABLE "notes" ADD COLUMN "search_vector" tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce("title", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("body_md", '')), 'B')
  ) STORED;
--> statement-breakpoint
CREATE INDEX "notes_search_vector_idx" ON "notes" USING gin ("search_vector");
--> statement-breakpoint

-- 2. ------------------------------------------------------ calendar_items ---
-- One row per dated thing in the app. Column list and order MUST stay in sync
-- with the pgView declaration in src/db/schema/calendar.ts.
--
-- `date` is the single grouping axis. Sources that already store a day-granular
-- date use it directly; the two that only have an instant (events.starts_at,
-- tasks.due_at) are converted in the OWNING USER'S timezone, so an 11pm event
-- lands on the day you experienced it rather than on a UTC boundary.
CREATE VIEW "calendar_items" AS

  -- events -------------------------------------------------------------------
  SELECT
    'event'::"calendar_source"                        AS "source",
    e."id"                                            AS "source_id",
    e."user_id"                                       AS "user_id",
    NULL::uuid                                        AS "parent_id",
    e."title"                                         AS "title",
    e."description"                                   AS "subtitle",
    (e."starts_at" AT TIME ZONE u."timezone")::date   AS "date",
    e."starts_at"                                     AS "starts_at",
    e."ends_at"                                       AS "ends_at",
    e."all_day"                                       AS "all_day",
    NULL::integer                                     AS "amount_minor",
    NULL::text                                        AS "value",
    e."kind"::text                                    AS "status",
    e."color"                                         AS "color"
  FROM "events" e
  JOIN "users" u ON u."id" = e."user_id"

  UNION ALL

  -- tasks --------------------------------------------------------------------
  -- Scheduled day wins over the deadline; a task with neither is not on the
  -- calendar at all.
  SELECT
    'task'::"calendar_source",
    t."id",
    t."user_id",
    t."project_id",
    t."title",
    p."name",
    COALESCE(t."scheduled_for", (t."due_at" AT TIME ZONE u."timezone")::date),
    t."due_at",
    NULL::timestamptz,
    true,
    NULL::integer,
    NULL::text,
    t."status"::text,
    p."color"
  FROM "tasks" t
  JOIN "users" u ON u."id" = t."user_id"
  LEFT JOIN "projects" p ON p."id" = t."project_id"
  WHERE COALESCE(t."scheduled_for", (t."due_at" AT TIME ZONE u."timezone")::date) IS NOT NULL

  UNION ALL

  -- habit logs ---------------------------------------------------------------
  SELECT
    'habit_log'::"calendar_source",
    hl."id",
    h."user_id",
    h."id",
    h."name",
    hl."note",
    hl."date",
    NULL::timestamptz,
    NULL::timestamptz,
    true,
    NULL::integer,
    hl."value"::text,
    'done'::text,
    h."color"
  FROM "habit_logs" hl
  JOIN "habits" h ON h."id" = hl."habit_id"

  UNION ALL

  -- transactions -------------------------------------------------------------
  SELECT
    'transaction'::"calendar_source",
    tr."id",
    tr."user_id",
    tr."account_id",
    COALESCE(NULLIF(tr."payee", ''), c."name", 'Transaction'),
    a."name",
    tr."date",
    NULL::timestamptz,
    NULL::timestamptz,
    true,
    tr."amount_minor",
    NULL::text,
    CASE WHEN tr."cleared" THEN 'cleared' ELSE 'uncleared' END,
    c."color"
  FROM "transactions" tr
  JOIN "accounts" a ON a."id" = tr."account_id"
  LEFT JOIN "categories" c ON c."id" = tr."category_id"

  UNION ALL

  -- workouts -----------------------------------------------------------------
  SELECT
    'workout'::"calendar_source",
    w."id",
    w."user_id",
    w."routine_id",
    COALESCE(NULLIF(w."name", ''), r."name", 'Workout'),
    w."notes",
    w."date",
    w."started_at",
    w."ended_at",
    w."started_at" IS NULL,
    NULL::integer,
    NULL::text,
    NULL::text,
    NULL::text
  FROM "workouts" w
  LEFT JOIN "routines" r ON r."id" = w."routine_id"

  UNION ALL

  -- notes --------------------------------------------------------------------
  SELECT
    'note'::"calendar_source",
    n."id",
    n."user_id",
    NULL::uuid,
    COALESCE(NULLIF(n."title", ''), 'Untitled note'),
    NULL::text,
    n."date",
    NULL::timestamptz,
    NULL::timestamptz,
    true,
    NULL::integer,
    NULL::text,
    n."kind"::text,
    NULL::text
  FROM "notes" n
  WHERE n."date" IS NOT NULL AND n."archived" = false

  UNION ALL

  -- challenge days -----------------------------------------------------------
  SELECT
    'challenge_day'::"calendar_source",
    cd."id",
    ch."user_id",
    ch."id",
    ch."name",
    'Day ' || cd."day_index"::text,
    cd."date",
    NULL::timestamptz,
    NULL::timestamptz,
    true,
    NULL::integer,
    cd."day_index"::text,
    cd."status"::text,
    ch."color"
  FROM "challenge_days" cd
  JOIN "challenge_attempts" ca ON ca."id" = cd."attempt_id"
  JOIN "challenges" ch ON ch."id" = ca."challenge_id"

  UNION ALL

  -- metric points ------------------------------------------------------------
  SELECT
    'metric_point'::"calendar_source",
    mp."id",
    ms."user_id",
    ms."id",
    ms."name",
    ms."unit",
    mp."date",
    NULL::timestamptz,
    NULL::timestamptz,
    true,
    NULL::integer,
    mp."value"::text,
    NULL::text,
    ms."color"
  FROM "metric_points" mp
  JOIN "metric_series" ms ON ms."id" = mp."series_id";
