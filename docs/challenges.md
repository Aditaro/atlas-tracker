# Challenges

Challenges are finite daily programmes: a focused container for a commitment
that should end, be reviewed and either be repeated or retired. They are not
another endlessly accumulating habit list.

## What is live

- Create a challenge of 1–3,650 days with one to twelve daily rules.
- Choose tick, count, duration, measure or note rules; each measured rule has an
  explicit positive target and optional unit, and a note rule is kept by
  writing something that day.
- Choose strict mode (a missed past day ends that attempt) or flexible mode
  (completion remains a percentage).
- Record only the current local calendar day. Check-ins are user-scoped,
  transactional and idempotent by `(attempt, date, rule)`.
- A fully satisfied day appears as passed and earns the existing 20-XP
  `challenge_day` award. Correcting the day below its requirements removes
  that award, matching habit check-in behaviour.
- The list uses `computeAttemptProgress` rather than trusting stored display
  flags, so an unfinished yesterday is visible correctly when the app next
  opens. Today itself never fails mid-day.

## Intentional current limits

- Rules are manual. Although the schema reserves `sourceType`/`sourceId` for
  a future habit/workout/metric link, the first UI does not offer an automatic
  check that it cannot verify.
- A strict missed attempt is shown as requiring a restart. Restart and abandon
  are explicit actions: a restart records the failed day and creates attempt
  `n + 1`; abandon preserves the history and stops the programme. No GET
  request silently starts a new attempt.
- Challenge check-ins still need the online shared-server deployment for
  laptop/phone consistency. The only queued offline write today is a Today
  habit check-in; see [`offline-design.md`](offline-design.md).

## Invariants

1. A challenge, attempt and rule are always reached through `challenges.userId`.
2. A rule log must belong to the selected challenge's active attempt.
3. The server derives "today" from the signed-in user's time zone; clients
   cannot backdate or future-date a check-in.
4. A day is passed only when every rule meets its target. Numeric values are
   set values for the day, not additive event logs.
5. Date arithmetic uses `DateString` helpers, never JavaScript UTC parsing.

## Next lifecycle slice

Add a compact attempt timeline, then linked automatic rules. Before linking
automatic sources, define exactly how edits, deletions and multiple same-day
source records reconcile into the one stored rule value.
