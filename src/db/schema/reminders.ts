import { boolean, index, integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { challenges } from "./challenges";
import { goals } from "./goals";
import { habits } from "./habits";
import { metricSeries } from "./metrics";
import { hobbies } from "./mind-extras";
import { createdAt, pk, users } from "./shared";
import { tasks } from "./tasks";

export const reminderKindEnum = pgEnum("reminder_kind", ["daily", "habit", "task", "money", "birthday", "streak", "goal", "challenge", "hobby", "measure"]);

/** A time of day on something you work at, or a free-text nudge. Due-ness is derived, never stored. */
export const reminders = pgTable(
  "reminders",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: reminderKindEnum().notNull(),
    habitId: uuid().references(() => habits.id, { onDelete: "cascade" }),
    taskId: uuid().references(() => tasks.id, { onDelete: "cascade" }),
    goalId: uuid().references(() => goals.id, { onDelete: "cascade" }),
    challengeId: uuid().references(() => challenges.id, { onDelete: "cascade" }),
    hobbyId: uuid().references(() => hobbies.id, { onDelete: "cascade" }),
    seriesId: uuid().references(() => metricSeries.id, { onDelete: "cascade" }),
    title: text(),
    /** 0 = Sunday. Null means every day. */
    weekdays: integer().array(),
    /** "HH:MM" in the user's timezone. */
    timeOfDay: text().notNull(),
    enabled: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("reminders_user_idx").on(t.userId)],
);
