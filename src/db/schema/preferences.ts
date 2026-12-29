/** Durable app-wide choices, kept separate from domain-specific settings. */
import { boolean, integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { updatedAt, users } from "./shared";

export const appTheme = pgEnum("app_theme", ["system", "light", "dark"]);

/** One row per person; preferences must be explicit columns, never a JSON bag. */
export const userPreferences = pgTable("user_preferences", {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  theme: appTheme().notNull().default("system"),
  /** 0 = Sunday … 6 = Saturday. Used by future weekly review surfaces. */
  weekStartsOn: integer().notNull().default(1),
  /** What you chose not to see behind the plus: "tasks", "habit:<id>". */
  quickHidden: text().array().notNull().default([]),
  /** The parts behind the plus in your order, and the shortcuts across its top. See src/lib/quick-shared.ts. */
  quickOrder: text().array().notNull().default([]),
  quickLinks: text().array().notNull().default([]),
  /** What Home shows, in your order; a minus in front is one you took off. See src/lib/home-parts.ts. */
  homeParts: text().array().notNull().default([]),
  /** What you put towards the wish list each month, or null if you haven't said. */
  wishMonthlyMinor: integer(),
  /** Days finished things stay on everyday screens. 0 means forever. */
  storageDays: integer().notNull().default(30),
  /** The story you follow, "off", or null until you choose. See src/lib/story/types.ts. */
  story: text(),
  /** Whether Atlas takes on the colours and movement of that story. */
  storyLook: boolean().notNull().default(true),
  updatedAt: updatedAt(),
});
