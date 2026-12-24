-- Study sessions reach the calendar.
--
-- The focus timer shipped after calendar_items was last rebuilt (0007), so a
-- finished session appeared nowhere on the calendar or the day spine, breaking
-- the "every module writes dated rows" rule. Same technique as 0007: replace the
-- enum (only this view refers to it) and rebuild the view with one more branch.
-- Column list and order MUST stay in sync with src/db/schema/calendar.ts.
DROP VIEW IF EXISTS "calendar_items";--> statement-breakpoint
ALTER TYPE "public"."calendar_source" RENAME TO "calendar_source_old";--> statement-breakpoint
CREATE TYPE "public"."calendar_source" AS ENUM('event', 'task', 'habit_log', 'transaction', 'workout', 'note', 'challenge_day', 'metric_point', 'food_entry', 'study_session');--> statement-breakpoint
DROP TYPE "public"."calendar_source_old";--> statement-breakpoint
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
  JOIN "metric_series" ms ON ms."id" = mp."series_id"

  UNION ALL

  -- food entries -------------------------------------------------------------
  -- The amount is in the food's own serving unit, so the value column carries
  -- the unit with it — "180 g" means something, "180" does not.
  SELECT
    'food_entry'::"calendar_source",
    fe."id",
    fe."user_id",
    f."id",
    f."name",
    f."brand",
    fe."date",
    NULL::timestamptz,
    NULL::timestamptz,
    true,
    NULL::integer,
    fe."amount"::text || ' ' || f."serving_unit",
    NULL::text,
    NULL::text
  FROM "food_entries" fe
  JOIN "foods" f ON f."id" = fe."food_id"

  UNION ALL

  -- study sessions -----------------------------------------------------------
  -- A cancelled session with no focus time was started and abandoned; showing
  -- it would be noise on the timeline, so only sessions with real focus time
  -- (or still in progress) appear.
  SELECT
    'study_session'::"calendar_source",
    ss."id",
    ss."user_id",
    NULL::uuid,
    ss."intention",
    ss."method"::text,
    (ss."started_at" AT TIME ZONE u."timezone")::date,
    ss."started_at",
    ss."ended_at",
    false,
    NULL::integer,
    round(ss."focus_seconds_elapsed" / 60.0)::int::text || ' min focus',
    ss."status"::text,
    NULL::text
  FROM "study_sessions" ss
  JOIN "users" u ON u."id" = ss."user_id"
  WHERE ss."status" <> 'cancelled' OR ss."focus_seconds_elapsed" > 0;
