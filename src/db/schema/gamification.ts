/**
 * gamification.ts — Habitica-inspired XP ledger and achievements.
 *
 * Total XP and level are DERIVED by summing `xp_events`, never stored, so they
 * can always be recomputed and cannot drift.
 * Level curve: level = floor(sqrt(total_xp / 50)) + 1 (src/lib/xp.ts).
 */
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { lifeAreaEnum } from "./habits";
import { createdAt, pk, updatedAt, users } from "./shared";

/** What earned the XP. Events, not entities — hence its own enum. */
export const xpSourceTypeEnum = pgEnum("xp_source_type", [
  "habit_log",
  "task",
  "workout",
  "challenge_day",
  "goal",
  "note",
  "metric_point",
  "achievement",
  "manual",
]);

/** Append-only awards. A missing area may be filled in before its habit is deleted. */
export const xpEvents = pgTable(
  "xp_events",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sourceType: xpSourceTypeEnum().notNull(),
    /**
     * POLYMORPHIC — deliberately NO foreign key. Points at the habit_log,
     * task, workout, challenge_day, … that earned the XP. Deleting the source
     * intentionally does NOT rewrite history; award a negative event instead.
     */
    sourceId: uuid(),
    /** Kept with habit awards so deleting the habit cannot move its XP. */
    area: lifeAreaEnum(),
    amount: integer().notNull(),
    reason: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("xp_events_user_created_idx").on(t.userId, t.createdAt),
    index("xp_events_created_at_idx").on(t.createdAt),
    index("xp_events_source_idx").on(t.sourceType, t.sourceId),
    /** One award per source event — makes a replayed mutation idempotent. */
    uniqueIndex("xp_events_source_uq").on(t.sourceType, t.sourceId, t.reason),
  ],
);

export const achievements = pgTable(
  "achievements",
  {
    id: pk(),
    key: text().notNull(),
    name: text().notNull(),
    description: text(),
    icon: text(),
    /** Rule spec evaluated by src/lib/insights — data, not a code branch. */
    criteriaJson: jsonb(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("achievements_key_uq").on(t.key)],
);

export const userAchievements = pgTable(
  "user_achievements",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    achievementId: uuid()
      .notNull()
      .references(() => achievements.id, { onDelete: "cascade" }),
    unlockedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("user_achievements_uq").on(t.userId, t.achievementId),
    index("user_achievements_unlocked_at_idx").on(t.unlockedAt),
  ],
);

/** A day covered with an earned free day: every habit missed that day is let off. */
export const freeDays = pgTable(
  "free_days",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("free_days_user_date_uq").on(t.userId, t.date)],
);

/** Real treats you name and price yourself. */
export const rewards = pgTable(
  "rewards",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    cost: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("rewards_user_idx").on(t.userId), check("rewards_cost_ck", sql`${t.cost} > 0`)],
);

/** Each time you took one, at the price it had then. Coins left are worked out from these, never stored. */
export const rewardClaims = pgTable(
  "reward_claims",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    cost: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("reward_claims_user_idx").on(t.userId, t.createdAt), check("reward_claims_cost_ck", sql`${t.cost} > 0`)],
);

/** Each chapter you have opened, story by story. The last of every four starts a boss, and `wonOn` is the day you beat it. */
export const storySteps = pgTable(
  "story_steps",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    story: text().notNull(),
    step: integer().notNull(),
    openedOn: date({ mode: "string" }).notNull(),
    wonOn: date({ mode: "string" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("story_steps_uq").on(t.userId, t.story, t.step), check("story_steps_step_ck", sql`${t.step} > 0`)],
);
