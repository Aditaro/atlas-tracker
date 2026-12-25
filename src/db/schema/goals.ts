/**
 * goals.ts — the connective tissue.
 *
 * A goal never stores a number you type; it LINKS to a source in any module
 * and derives progress from that module's event log. `goal_links.source_id` is
 * therefore polymorphic and carries NO foreign key — see the note on the
 * column.
 */
import { type AnyPgColumn } from "drizzle-orm/pg-core";
import {
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, sourceTypeEnum, updatedAt, users } from "./shared";
import { projects } from "./tasks";

export const goalStatusEnum = pgEnum("goal_status", [
  "active",
  "paused",
  "achieved",
  "abandoned",
]);

/** Whether success means reaching at least, or at most, the target. */
export const goalDirectionEnum = pgEnum("goal_direction", ["increase", "decrease"]);

/** How to reduce the linked source's rows into one current value. */
export const goalAggregationEnum = pgEnum("goal_aggregation", [
  "count",
  "sum",
  "sum_distance",
  "latest",
  "streak",
  "balance",
  "max_weight",
  "max_reps",
  "est_1rm",
]);

/** Optional per-period target layered on a counted or summed goal. */
export const goalCadenceEnum = pgEnum("goal_cadence", ["weekly", "monthly"]);

export const goals = pgTable(
  "goals",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text().notNull(),
    description: text(),
    targetValue: numeric({ precision: 16, scale: 4, mode: "number" }),
    unit: text(),
    direction: goalDirectionEnum().notNull().default("increase"),
    startsOn: date({ mode: "string" }),
    dueOn: date({ mode: "string" }),
    status: goalStatusEnum().notNull().default("active"),
    cadence: goalCadenceEnum(),
    cadenceTarget: numeric({ precision: 16, scale: 4, mode: "number" }),
    color: text(),
    icon: text(),
    parentGoalId: uuid().references((): AnyPgColumn => goals.id, {
      onDelete: "set null",
    }),
    projectId: uuid().references(() => projects.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("goals_user_idx").on(t.userId),
    index("goals_status_idx").on(t.userId, t.status),
    index("goals_due_on_idx").on(t.dueOn),
    index("goals_starts_on_idx").on(t.startsOn),
    index("goals_parent_idx").on(t.parentGoalId),
    index("goals_project_idx").on(t.projectId),
  ],
);

export const goalLinks = pgTable(
  "goal_links",
  {
    id: pk(),
    goalId: uuid()
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    sourceType: sourceTypeEnum().notNull(),
    /**
     * POLYMORPHIC — deliberately NO foreign key. Points at habits, metric
     * series, accounts, categories, exercises, challenges or projects
     * depending on `source_type`; a single FK cannot span those tables.
     * Validated in src/lib/goals.ts.
     */
    sourceId: uuid().notNull(),
    aggregation: goalAggregationEnum().notNull(),
    /** Optional weight when a goal fans out over several links. */
    weight: numeric({ precision: 8, scale: 4, mode: "number" })
      .notNull()
      .default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("goal_links_goal_idx").on(t.goalId),
    index("goal_links_source_idx").on(t.sourceType, t.sourceId),
  ],
);

/** One private reflection per goal per week; editing the week updates this row. */
export const goalCheckins = pgTable(
  "goal_checkins",
  {
    id: pk(),
    goalId: uuid()
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    /** The Monday of the week being reflected on. */
    weekStart: date({ mode: "string" }).notNull(),
    /** 1 (not confident) to 5 (very confident). */
    confidence: integer().notNull(),
    feeling: text(),
    blockers: text(),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("goal_checkins_goal_week_uq").on(t.goalId, t.weekStart),
    index("goal_checkins_week_idx").on(t.weekStart),
  ],
);

/** What you did towards a goal, in words. A goal with no target and no links is tracked by these alone. */
export const goalNotes = pgTable(
  "goal_notes",
  {
    id: pk(),
    goalId: uuid()
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    body: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("goal_notes_goal_date_idx").on(t.goalId, t.date)],
);

/** A manual, dated checkpoint on the way to a goal. */
export const goalMilestones = pgTable(
  "goal_milestones",
  {
    id: pk(),
    goalId: uuid()
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    title: text().notNull(),
    dueOn: date({ mode: "string" }).notNull(),
    doneOn: date({ mode: "string" }),
    createdAt: createdAt(),
  },
  (t) => [index("goal_milestones_goal_idx").on(t.goalId, t.dueOn)],
);
