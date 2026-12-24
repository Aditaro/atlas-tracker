import { boolean, date, index, integer, pgEnum, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { createdAt, pk, updatedAt, users } from "./shared";

export const ideaStatusEnum = pgEnum("idea_status", ["raw", "exploring", "shelved", "built"]);

export const ideas = pgTable(
  "ideas",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text().notNull(),
    body: text(),
    status: ideaStatusEnum().notNull().default("raw"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("ideas_user_status_idx").on(t.userId, t.status)],
);

export const hobbies = pgTable(
  "hobbies",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    archived: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("hobbies_user_name_uq").on(t.userId, sql`lower(${t.name})`)],
);

export const hobbySessions = pgTable(
  "hobby_sessions",
  {
    id: pk(),
    hobbyId: uuid().notNull().references(() => hobbies.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    minutes: integer(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [index("hobby_sessions_hobby_date_idx").on(t.hobbyId, t.date)],
);

export const meditationSessions = pgTable(
  "meditation_sessions",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    minutes: integer().notNull(),
    /** What kind (breath, body scan, mantra…). */
    kind: text(),
    /** What it was about / how it went. */
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [index("meditation_user_date_idx").on(t.userId, t.date)],
);

import { smallint } from "drizzle-orm/pg-core";

/** Birthdays and anniversaries recur yearly; stored as month/day (+ optional year) and derived each time. */
export const specialDays = pgTable(
  "special_days",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    name: text().notNull(),
    month: smallint().notNull(),
    day: smallint().notNull(),
    year: smallint(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("special_days_user_kind_name_uq").on(t.userId, t.kind, sql`lower(${t.name})`)],
);

export const practiceProblems = pgTable(
  "practice_problems",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    platform: text().notNull().default("leetcode"),
    title: text().notNull(),
    difficulty: text(),
    topic: text(),
    url: text(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [index("practice_problems_user_date_idx").on(t.userId, t.date)],
);
