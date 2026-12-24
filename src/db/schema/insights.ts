/**
 * insights.ts — output of the rule-based insights engine.
 *
 * Rules live in src/lib/insights/*.ts, run nightly and on demand, and are
 * cached per period. Deliberately rule-based rather than LLM: deterministic,
 * free, offline, and the data never leaves the machine.
 */
import {
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, users } from "./shared";

export const insightKindEnum = pgEnum("insight_kind", [
  "finance",
  "habits",
  "fitness",
  "tasks",
  "notes",
  "goals",
  "challenges",
  "metrics",
  "cross_module",
]);

/** Tone stays encouraging: "critical" means urgent, never shaming. */
export const insightSeverityEnum = pgEnum("insight_severity", [
  "info",
  "positive",
  "warning",
  "critical",
]);

export const insights = pgTable(
  "insights",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Stable rule identity, e.g. "finance.category_vs_3mo_avg:dining". */
    key: text().notNull(),
    kind: insightKindEnum().notNull(),
    severity: insightSeverityEnum().notNull().default("info"),
    title: text().notNull(),
    body: text(),
    /** Numbers behind the sentence, for the card's sparkline. */
    payloadJson: jsonb(),
    periodStart: date({ mode: "string" }),
    periodEnd: date({ mode: "string" }),
    createdAt: createdAt(),
    dismissedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    /** One insight per rule per period — re-running the engine is a no-op. */
    uniqueIndex("insights_key_period_uq").on(
      t.userId,
      t.key,
      t.periodStart,
      t.periodEnd,
    ),
    index("insights_user_created_idx").on(t.userId, t.createdAt),
    index("insights_kind_idx").on(t.kind),
    index("insights_dismissed_at_idx").on(t.dismissedAt),
    index("insights_period_start_idx").on(t.periodStart),
  ],
);
