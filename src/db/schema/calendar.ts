/**
 * calendar.ts — standalone events, plus the `calendar_items` view.
 *
 * Guiding principle #1: ONE date axis. Every module writes dated rows that are
 * unioned into `calendar_items`; the calendar, the Today dashboard and stats
 * all read from it. Adding a module = one more `UNION ALL`.
 *
 * The view itself is hand-written SQL (see
 * drizzle/0001_calendar_and_search.sql) because drizzle-kit cannot express a
 * multi-table union view. It is declared here with `.existing()` so drizzle
 * gives us typed `db.select().from(calendarItems)` without trying to own the
 * DDL.
 */
import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  pgView,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, updatedAt, users } from "./shared";

export const eventKindEnum = pgEnum("event_kind", [
  "milestone",
  "event",
  "reminder",
]);

/** Every row the calendar can show, tagged by which module it came from. */
export const calendarSourceEnum = pgEnum("calendar_source", [
  "event",
  "task",
  "habit_log",
  "transaction",
  "workout",
  "note",
  "challenge_day",
  "metric_point",
  "food_entry",
  "study_session",
]);

export const events = pgTable(
  "events",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text().notNull(),
    description: text(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }),
    allDay: boolean().notNull().default(false),
    kind: eventKindEnum().notNull().default("event"),
    color: text(),
    /** RFC-5545 RRULE; expanded on read, never materialized. */
    recurrenceRule: text(),
    location: text(),
    /** Who it was with: plain text, not a contact. */
    withWhom: text(),
    /** Optional 1–5 for how an outing went. */
    rating: smallint(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("events_user_idx").on(t.userId),
    index("events_starts_at_idx").on(t.startsAt),
    index("events_user_starts_at_idx").on(t.userId, t.startsAt),
    index("events_ends_at_idx").on(t.endsAt),
    index("events_kind_idx").on(t.kind),
  ],
);

/**
 * Read-only union across events, tasks, habit_logs, transactions, workouts,
 * notes, challenge_days, metric_points and food_entries.
 *
 * `.existing()` = defined by hand-written SQL, not managed by drizzle-kit.
 * Keep these columns in sync with drizzle/0001_calendar_and_search.sql.
 */
export const calendarItems = pgView("calendar_items", {
  /** Which module the row came from. */
  source: calendarSourceEnum().notNull(),
  /** PK of the underlying row — NOT unique across sources on its own. */
  sourceId: uuid().notNull(),
  userId: uuid().notNull(),
  /** Parent entity where one exists (habit, series, account, challenge). */
  parentId: uuid(),
  title: text().notNull(),
  subtitle: text(),
  /** The single day axis. Never null — this is what the calendar groups by. */
  date: date({ mode: "string" }).notNull(),
  startsAt: timestamp({ withTimezone: true }),
  endsAt: timestamp({ withTimezone: true }),
  allDay: boolean().notNull(),
  /** Populated for transactions only. Minor units, signed. */
  amountMinor: integer(),
  /** Populated for habit_logs, metric_points and food_entries. */
  value: text(),
  status: text(),
  color: text(),
}).existing();
