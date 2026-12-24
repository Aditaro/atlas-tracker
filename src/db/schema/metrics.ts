/**
 * metrics.ts — generic numeric tracking.
 *
 * This one table pair absorbs body weight, resting HR, LeetCode rating, chess
 * elo and anything else numeric over time — adding a new tracked number is
 * data entry, not a migration.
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

import { createdAt, pk, updatedAt, users } from "./shared";

/** Which way is "better" — drives arrow colour and goal on-track logic. */
export const metricDirectionEnum = pgEnum("metric_direction", ["up", "down"]);

export const metricSeries = pgTable(
  "metric_series",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Stable slug, e.g. "leetcode_rating", "body_weight". */
    key: text().notNull(),
    name: text().notNull(),
    unit: text(),
    direction: metricDirectionEnum().notNull().default("up"),
    color: text(),
    icon: text(),
    archived: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("metric_series_user_key_uq").on(t.userId, t.key),
    index("metric_series_user_idx").on(t.userId),
  ],
);

/** Child row — inherits its owner through `metric_series.user_id`. */
export const metricPoints = pgTable(
  "metric_points",
  {
    id: pk(),
    seriesId: uuid()
      .notNull()
      .references(() => metricSeries.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    value: numeric({ precision: 16, scale: 4, mode: "number" }).notNull(),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("metric_points_series_date_uq").on(t.seriesId, t.date),
    index("metric_points_date_idx").on(t.date),
    index("metric_points_series_idx").on(t.seriesId),
  ],
);
