/**
 * challenges.ts — 75 Hard and friends.
 *
 * `strict_mode` implements the 75 Hard rule: miss one requirement and the
 * ATTEMPT fails, a new attempt starts at day 1, and the failed attempt is
 * preserved as history rather than deleted — hence attempts being a table
 * rather than columns on `challenges`.
 *
 * A rule may carry an optional `source_type`/`source_id` so "2× 45-minute
 * workouts" auto-ticks when you log a workout instead of being checked twice.
 */
import {
  boolean,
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

/* ------------------------------------------------------------------ enums */

export const challengeStatusEnum = pgEnum("challenge_status", [
  "draft",
  "active",
  "completed",
  "abandoned",
]);

export const challengeOutcomeEnum = pgEnum("challenge_outcome", [
  "in_progress",
  "completed",
  "failed",
  "abandoned",
]);

export const challengeRuleKindEnum = pgEnum("challenge_rule_kind", [
  "bool",
  "count",
  "duration",
  "metric",
  "note",
]);

export const challengeDayStatusEnum = pgEnum("challenge_day_status", [
  "pending",
  "passed",
  "failed",
]);

/* ----------------------------------------------------------------- tables */

export const challenges = pgTable(
  "challenges",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text(),
    durationDays: integer().notNull(),
    /** True = miss one rule and the whole attempt restarts at day 1. */
    strictMode: boolean().notNull().default(true),
    icon: text(),
    color: text(),
    status: challengeStatusEnum().notNull().default("draft"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("challenges_user_idx").on(t.userId),
    index("challenges_status_idx").on(t.userId, t.status),
  ],
);

export const challengeAttempts = pgTable(
  "challenge_attempts",
  {
    id: pk(),
    challengeId: uuid()
      .notNull()
      .references(() => challenges.id, { onDelete: "cascade" }),
    /** 1-based; a strict-mode failure creates attempt_no + 1. */
    attemptNo: integer().notNull().default(1),
    startedOn: date({ mode: "string" }).notNull(),
    endedOn: date({ mode: "string" }),
    outcome: challengeOutcomeEnum().notNull().default("in_progress"),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("challenge_attempts_no_uq").on(t.challengeId, t.attemptNo),
    index("challenge_attempts_challenge_idx").on(t.challengeId),
    index("challenge_attempts_started_on_idx").on(t.startedOn),
    index("challenge_attempts_outcome_idx").on(t.outcome),
  ],
);

export const challengeRules = pgTable(
  "challenge_rules",
  {
    id: pk(),
    challengeId: uuid()
      .notNull()
      .references(() => challenges.id, { onDelete: "cascade" }),
    label: text().notNull(),
    kind: challengeRuleKindEnum().notNull().default("bool"),
    targetValue: numeric({ precision: 12, scale: 3, mode: "number" }),
    unit: text(),
    /** Optional auto-tick source. Null = manually checked each day. */
    sourceType: sourceTypeEnum(),
    /**
     * POLYMORPHIC — deliberately NO foreign key. Resolves against whichever
     * table `source_type` names (habit, exercise, metric_series, …); a single
     * FK cannot span those tables.
     */
    sourceId: uuid(),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("challenge_rules_challenge_idx").on(t.challengeId),
    index("challenge_rules_source_idx").on(t.sourceType, t.sourceId),
  ],
);

export const challengeDays = pgTable(
  "challenge_days",
  {
    id: pk(),
    attemptId: uuid()
      .notNull()
      .references(() => challengeAttempts.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    /** 1-based day number within the attempt. */
    dayIndex: integer().notNull(),
    status: challengeDayStatusEnum().notNull().default("pending"),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("challenge_days_attempt_date_uq").on(t.attemptId, t.date),
    uniqueIndex("challenge_days_attempt_index_uq").on(t.attemptId, t.dayIndex),
    index("challenge_days_date_idx").on(t.date),
    index("challenge_days_status_idx").on(t.status),
  ],
);

export const challengeRuleLogs = pgTable(
  "challenge_rule_logs",
  {
    id: pk(),
    challengeDayId: uuid()
      .notNull()
      .references(() => challengeDays.id, { onDelete: "cascade" }),
    ruleId: uuid()
      .notNull()
      .references(() => challengeRules.id, { onDelete: "cascade" }),
    value: numeric({ precision: 12, scale: 3, mode: "number" }),
    done: boolean().notNull().default(false),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("challenge_rule_logs_uq").on(t.challengeDayId, t.ruleId),
    index("challenge_rule_logs_day_idx").on(t.challengeDayId),
    index("challenge_rule_logs_rule_idx").on(t.ruleId),
  ],
);
