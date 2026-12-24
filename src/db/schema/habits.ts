/**
 * habits.ts — habit definitions and their daily logs.
 *
 * Streaks are DERIVED (window function in src/lib/streaks.ts), never stored —
 * a stored counter drifts the first time you backfill a day.
 * `difficulty` feeds the XP award, Habitica-style.
 */
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, updatedAt, users } from "./shared";

export const habitDifficultyEnum = pgEnum("habit_difficulty", [
  "trivial",
  "easy",
  "medium",
  "hard",
]);

export const habitKindEnum = pgEnum("habit_kind", ["build", "break"]);
export const habitBreakModeEnum = pgEnum("habit_break_mode", ["quit", "limit"]);

/** The sides of life that level up on their own. */
export const lifeAreaEnum = pgEnum("life_area", ["body", "mind", "craft", "life"]);

export const habits = pgTable(
  "habits",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text(),
    kind: habitKindEnum().notNull().default("build"),
    /** Null for build habits; quit means abstinence, limit means a daily cap. */
    breakMode: habitBreakModeEnum(),
    dailyCap: integer(),
    /**
     * User-defined schedule. Shape is `HabitSchedule` from src/lib/streaks.ts
     * and MUST stay in step with it:
     *   { kind: "daily" }
     *   { kind: "weekdays", weekdays: [1,3,5] }   // 0 = Sunday
     *   { kind: "times_per_week", timesPerWeek: 4, weekStartsOn?: 1 }
     * Data, not an enum branch in code — adding a schedule kind is a change
     * to streaks.ts, not a migration.
     */
    scheduleJson: jsonb(),
    /** e.g. "pages", "minutes", "reps". Null = simple yes/no habit. */
    unit: text(),
    targetValue: numeric({ precision: 12, scale: 3, mode: "number" }),
    color: text(),
    icon: text(),
    difficulty: habitDifficultyEnum().notNull().default("medium"),
    /** Which side of life this builds; its XP counts towards that side's level. */
    area: lifeAreaEnum().notNull().default("life"),
    archived: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("habits_user_idx").on(t.userId),
    index("habits_archived_idx").on(t.userId, t.archived),
  ],
);

/** Child log row — inherits its owner through `habits.user_id`. */
export const habitLogs = pgTable(
  "habit_logs",
  {
    id: pk(),
    habitId: uuid()
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    /** 1 for a plain check-off, otherwise the measured amount. */
    value: numeric({ precision: 12, scale: 3, mode: "number" })
      .notNull()
      .default(1),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("habit_logs_habit_date_uq").on(t.habitId, t.date),
    index("habit_logs_date_idx").on(t.date),
    index("habit_logs_habit_idx").on(t.habitId),
  ],
);

/** A day deliberately left out: rest, ill, travelling. It neither counts nor breaks the streak. */
export const habitSkips = pgTable(
  "habit_skips",
  {
    id: pk(),
    habitId: uuid().notNull().references(() => habits.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("habit_skips_habit_date_uq").on(t.habitId, t.date)],
);

/** One occurrence of a break habit. Several slips can share a date. */
export const habitSlips = pgTable(
  "habit_slips",
  {
    id: pk(),
    habitId: uuid()
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    note: text().notNull(),
    trigger: text(),
    mood: text(),
    createdAt: createdAt(),
  },
  (t) => [index("habit_slips_habit_date_idx").on(t.habitId, t.date)],
);
