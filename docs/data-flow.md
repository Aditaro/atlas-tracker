# How data flows through Atlas

Verified against the code on 2026-12-18; money, food, habits, levels, media and
storage checked again on 2026-12-24. Update this when you add a module: the
"New module checklist" at the bottom is the point of the document.

## The rule

Every module owns its own tables and writes only to them. Everything else is
**derived at read time** from those tables. Nothing is copied between modules,
so a correction in one place (a back-dated log, an edited transaction) is
correct everywhere on the next page load, with nothing to resync.

```
 write ──► module's own tables ──┬─► calendar_items view ─► Calendar, Today spine, Today pulse
                                 ├─► module queries ──────► the module's own pages
                                 ├─► stats queries ───────► Stats, weekly review
                                 ├─► goals queries ───────► Goal progress and pace
                                 ├─► xp_events (some) ────► Level, XP bar
                                 └─► export / backup ─────► JSON export, db:backup
```

## What each write touches

| You do this | Writes to | Also shows up in | Does *not* touch |
|---|---|---|---|
| Check off a build habit | `habit_logs`, `xp_events` (with the habit's area; one more for a day with every due habit done) | Today and its opponent, captured pieces on Levels, Habits, Stats, calendar, spine, goals sourced from that habit | — |
| Log a slip on a break habit | `habit_slips` | Habit page, Today (not as a build habit), export with journals | XP, calendar, Stats completion rate, goals |
| Complete a task | `tasks`, `xp_events`; may create the next recurring instance | Today and its opponent, Tasks, calendar | — |
| Log a workout set | `workouts`, `workout_sets`, `personal_records`, `xp_events` | Fitness, Today (last workout), calendar | — |
| Log a meal | `food_entries` | Track food, Today, calendar, Body XP | — |
| Add a transaction | `transactions` | Finance, Today money strip, Stats, calendar, goals sourced from that account | Transfers are two legs that net to zero and never count as income or spend |
| Put money into an investment | `transactions` (marked invested) and `investment_entries`, with one shared id, in one transaction | Money, Investments; correcting or deleting the transaction does the same to the entry | Spending and budgets: it is not counted as spent |
| Save the monthly plan | `recurring_bills` for salary, investing, subscriptions and bills; `user_preferences.wish_monthly_minor` for the wish list | Money, Bills, Wish list. What is free to spend is worked out from these and your budgets | `transactions`: nothing is posted until you mark it |
| Record a metric point | `metric_points` | Stats, calendar, goals sourced from that series | — |
| Write a note or journal | `notes`, `note_links`, `taggings` | Notes, backlinks, calendar | Journals and slip notes are left out of the default export |
| Run a focus session | `study_sessions` | Today focus card, Study history, calendar, spine | — |
| Check in to a challenge (tick, amount or note) | `challenge_days`, `challenge_rule_logs`, `xp_events` | Challenges, Home, the plus, calendar | — |
| Import a bank/UPI CSV | `transactions` (source `csv`, per-row hash), `csv_imports` | Finance, calendar, Stats, Summary | Re-importing adds nothing already there |
| Mark a bill paid | `transactions` (source `recurring`) + `bill_payments`, and `investment_entries` for a SIP tied to an investment, in one transaction | Finance, Bills (due state derived) | — |
| Log a practice problem | `practice_problems`, and the "Problems solved" `metric_points` for that day (same transaction) | Practice, Measures, goals/Stats on that measure, calendar (via the metric point) | — |
| Add a measure reading or import a CSV | `metric_points` (one per day; re-writing a date replaces it) | Measures, Summary, calendar, goals | — |
| Set a reminder (habit, task, goal, challenge, hobby, measure or free text) | `reminders` | The page of the thing itself, Settings → Reminders, and the phone's plan (`/api/reminders/plan`). Whatever is already done that day stays quiet | — |
| Write a note on a goal | `goal_notes` | Goals, Home, the plus, the logging streak, export | XP; a notes-only goal has no number, so it is marked achieved by hand |
| Log something on a project | `project_notes` | The project, the logging streak, Summary, export with journals | XP |
| Put a task or goal in a project, or take it out | `project_id` on `tasks` or `goals` | The project and how far along it is (worked out, never stored), Home | The task or goal itself; deleting a project keeps both |
| Finish a project | `projects.finished_on` | Projects, Summary; its deadline shows as done in the calendar | Tasks and goals still open in it |
| Rest a habit, or use a free day | `habit_skips`, `free_days` | Habits, streaks, reminders | Strict challenges: neither covers a missed day there |
| Follow a story, open a chapter, or finish a boss | `user_preferences.story`, `story_steps`, `xp_events` (100 once per boss) | Home (a boss in place of the day's opponent), Story, Review, Levels | A boss's health: it is worked out from the days logged since its chapter opened, never stored |
| Copy a day's food totals | `macro_days` (replaces that day's logged foods in the totals) | Food, the plus, export | `food_entries` stay as they were |
| Add meditation, a hobby session, a media item, an idea, a daily photo or a voice note | their own tables (`meditation_sessions`, `hobby_sessions`, `media_items`, `ideas`, `daily_photos`, `voice_notes`; files in `files` + `file_blobs`) | Their own pages and the Summary | **Not** the calendar/spine: by choice (the calendar stays simple); Summary reads them directly |
| Add something to a list | `list_items` (and `lists.updated_at`); its picture in `files` + `file_blobs`. For a link, Atlas first saves it, then visits the page once for its title and picture (`lib/link-preview.ts`) | Notes → Lists, Summary, the logging streak, export | XP, the calendar. Deleting an item or a list deletes its pictures |
| Add a voice note to the journal | that day's journal `notes` row (created or appended to), its `note_links`, `voice_notes.promoted_note_id` | Notes, calendar, export with journals | The recording itself; a second press is refused |
| Import a bank CSV | `transactions`, `csv_imports`; each row takes the category you last used for the same payee, if any | Finance, budgets, Stats, calendar, account goals | Existing transactions are never re-categorised |
| Add event who/rating/photos, or a birthday | `events` columns, `event_photos`, `special_days` | Calendar event page; birthdays strip on Calendar | — |
| Pause/achieve/abandon/delete a goal | `goals.status` or the goal and its links/check-ins/milestones | Goals | The records the goal measured |

## The shared date axis

`calendar_items` is a Postgres view that unions ten sources: events, tasks,
habit logs, transactions, workouts, notes, challenge days, metric points,
food entries (migration `0007`) and study sessions (migration `0016`; abandoned
sessions with no focus time are left out). The Calendar page, the Today spine and the
Today pulse all read it, which is why a new module appears everywhere once it
has one `UNION ALL` branch.

## Derived, never stored

Streaks, break-habit clean runs, XP-to-level, personal records, goal progress,
account balances, net worth, the day's opponent, captured pieces and what is in
Storage are computed from rows each time. There is no
counter to drift out of date after a backfill.

## What runs in the background

Very little, on purpose:

- **On start:** the container runs pending migrations before serving, and the
  app only reports healthy once it can query Postgres (`/api/health`).
- **In the browser:** a service worker caches the app shell. Today habit
  check-ins that fail on a dropped connection queue in a small outbox and
  replay when you are back online. Nothing else is written offline.
- **While a study timer is open:** opt-in browser notifications and cue sounds
  fire from the page. They stop if the page is closed.
- **Reminders** are polled once a minute by the open page
  (`/api/reminders/due`); each shows once a day per browser. In a browser
  nothing fires while Atlas is closed. The Android app keeps the plan from
  `/api/reminders/plan`, fetched again after every save, and shows them itself, open or closed, without starting the server.
- **No cron jobs, no push sender, no worker.**

## Failure isolation

- Today loads each section independently. If one query fails, that section
  shows "couldn't load" and the other nine render. This is covered by an
  integration test that deliberately breaks a table.
- A page that fails shows `error.tsx` inside the app shell, so the menu still
  works. `global-error.tsx` is the last resort if the shell itself fails.
- Writes are idempotent by client-generated UUID, so a retried request lands on
  the same row instead of creating a duplicate.
- Concurrent timer actions are guarded: the second tab gets a 409 instead of
  silently overwriting the first.

## Known gaps in the flow

1. **Goals are not on the date axis** either. They are a lens, so that may be
   fine. Decisions became ordinary notes (migration `0037`), dated the day they
   were decided. The old `decisions` tables are kept for the JSON export; no screen reads them.
2. **Task and workout goals** count finished work only (`tasks.status = done`,
   `workouts.ended_at` set). The link holds a project or routine id, or the
   user's own id for "all of them". `lib/queries/goal-activity.ts` is the one
   loader for the goals page and the monthly look-back.
3. **Orphan risk:** goal links point at a polymorphic
   `source_type` + `source_id`, so the database cannot enforce them with
   foreign keys. Ownership is checked in the write route, and a route that
   deletes a source has to clear its links itself
   (`lib/queries/forget-source.ts`).
4. **Rate limiting is in memory** and resets on restart. Deliberate for one user
   (see `lib/rate-limit.ts`).
5. **Newer modules aren't on `calendar_items`** (meditation, hobbies, media,
   practice, photos, voice, ideas, lists, bills). Deliberate, to keep the calendar
   simple; the Summary page reads them directly. Add a view branch only if you
   want one on the calendar/spine.
6. **Files live in Postgres** (`bytea`). Fine at personal scale; large video
   would need a different store. The JSON export carries records, not bytes;
   `db:backup` carries both.

## New module checklist

1. Own tables; user-scoped queries; client-supplied UUIDs for writes.
2. Zod schema shared by the form and the route.
3. A dated column, and *if it should appear on the calendar/spine*, a
   `UNION ALL` branch in `calendar_items` (new migration, new `calendar_source`
   enum value). Otherwise let the Summary query it directly.
4. Decide explicitly: XP or no XP; goal source or not; Stats or not.
5. Add it to the JSON export (decide whether it is private like journals).
6. Check `npm run db:backup` / `db:restore` row counts pick it up (they do
   automatically for any public table).
7. Add it to the Today page as an isolated section.
8. Extend the isolated integration test.
