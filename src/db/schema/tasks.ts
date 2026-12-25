/**
 * tasks.ts — projects and tasks.
 *
 * Recurring tasks store an RRULE and materialize ONLY the next instance on
 * completion, so the table never fills with unbounded future rows.
 */
import { type AnyPgColumn } from "drizzle-orm/pg-core";
import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, updatedAt, users } from "./shared";

export const taskStatusEnum = pgEnum("task_status", [
  "todo",
  "in_progress",
  "done",
  "cancelled",
]);

export const taskPriorityEnum = pgEnum("task_priority", [
  "none",
  "low",
  "medium",
  "high",
  "urgent",
]);

export const projects = pgTable(
  "projects",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** What it is for. */
    description: text(),
    dueOn: date({ mode: "string" }),
    /** Null while you are still on it. */
    finishedOn: date({ mode: "string" }),
    color: text(),
    icon: text(),
    archived: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("projects_user_idx").on(t.userId),
    index("projects_archived_idx").on(t.userId, t.archived),
  ],
);

/** What you did on a project, in words. */
export const projectNotes = pgTable(
  "project_notes",
  {
    id: pk(),
    projectId: uuid().notNull().references(() => projects.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    body: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("project_notes_project_date_idx").on(t.projectId, t.date)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text().notNull(),
    notes: text(),
    status: taskStatusEnum().notNull().default("todo"),
    priority: taskPriorityEnum().notNull().default("none"),
    /** Hard deadline (an instant — "due 17:00 Friday"). */
    dueAt: timestamp({ withTimezone: true }),
    /** The day you intend to do it. Day-granular: this is the calendar axis. */
    scheduledFor: date({ mode: "string" }),
    completedAt: timestamp({ withTimezone: true }),
    projectId: uuid().references(() => projects.id, { onDelete: "set null" }),
    /** RFC-5545 RRULE string; next instance materialized on completion. */
    recurrenceRule: text(),
    parentTaskId: uuid().references((): AnyPgColumn => tasks.id, {
      onDelete: "cascade",
    }),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("tasks_user_idx").on(t.userId),
    index("tasks_status_idx").on(t.userId, t.status),
    index("tasks_due_at_idx").on(t.dueAt),
    index("tasks_scheduled_for_idx").on(t.scheduledFor),
    index("tasks_completed_at_idx").on(t.completedAt),
    index("tasks_project_idx").on(t.projectId),
    index("tasks_parent_idx").on(t.parentTaskId),
  ],
);
