/**
 * study.ts — saved study-timer modes and their durable session records.
 *
 * A session stores a snapshot of its timer plan instead of only a preset id.
 * Presets are editable; the recorded plan is the evidence of what actually
 * ran. The current phase is an absolute-time state, never a ticking counter,
 * so an active timer survives a refresh or ordinary backgrounding.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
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

import type { TimerPlan } from "@/lib/study-timer";

import { createdAt, pk, updatedAt, users } from "./shared";
import { tasks } from "./tasks";

/* ------------------------------------------------------------------ enums */

export const studyMethod = pgEnum("study_method", [
  "reading",
  "practice",
  "retrieval",
  "flashcards",
  "writing",
  "other",
]);

export const studySessionStatus = pgEnum("study_session_status", [
  "running",
  "paused",
  "completed",
  "cancelled",
]);

export const studyTimerTheme = pgEnum("study_timer_theme", [
  "timelapse",
  "minimal",
  "high_contrast",
]);

/* ----------------------------------------------------------------- tables */

/**
 * A reusable timer mode. Null focus/block fields mean an open-ended Flow
 * session; see `timerPresetShapeSchema` for the matching wire contract.
 */
export const studyPresets = pgTable(
  "study_presets",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    focusSeconds: integer(),
    shortBreakSeconds: integer(),
    longBreakSeconds: integer(),
    cyclesBeforeLongBreak: integer(),
    plannedFocusBlocks: integer(),
    theme: studyTimerTheme().notNull().default("timelapse"),
    defaultMethod: studyMethod(),
    /** A break can appear without requiring the browser to play a cue. */
    breakReminder: boolean().notNull().default(true),
    archived: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("study_presets_user_idx").on(t.userId),
    index("study_presets_archived_idx").on(t.userId, t.archived),
  ],
);

/**
 * One started study session. `planJson` is deliberately a per-session
 * snapshot: changing a preset tomorrow must not rewrite yesterday's study
 * history or an active timer.
 */
export const studySessions = pgTable(
  "study_sessions",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Null for an ad-hoc session. Historical sessions survive preset removal. */
    presetId: uuid().references(() => studyPresets.id, { onDelete: "set null" }),
    /** Optional direct link for starting a focused task session. */
    taskId: uuid().references(() => tasks.id, { onDelete: "set null" }),
    /** Short user-facing label, kept as `intention` for the original schema contract. */
    intention: text().notNull(),
    /** Optional working context: source, chapter, questions, or a reminder. */
    notes: text(),
    method: studyMethod(),
    planJson: jsonb().$type<TimerPlan>().notNull(),
    status: studySessionStatus().notNull().default("running"),

    /** Current phase's index in `planJson.phases`, retained after completion. */
    currentPhaseIndex: integer().notNull().default(0),
    /** Instant when the current phase most recently started or resumed. */
    phaseStartedAt: timestamp({ withTimezone: true }),
    /** Null for Flow; paused sessions preserve their remaining seconds too. */
    phaseEndsAt: timestamp({ withTimezone: true }),
    /** Null for a running timed phase or an open-ended Flow phase. */
    pausedRemainingSeconds: integer(),
    /** Time already spent in the current phase before its most recent resume. */
    currentPhaseElapsedSeconds: integer().notNull().default(0),

    /** Accumulated only as phases transition; supports honest later analysis. */
    focusSecondsElapsed: integer().notNull().default(0),
    breakSecondsElapsed: integer().notNull().default(0),
    pauseCount: integer().notNull().default(0),

    startedAt: timestamp({ withTimezone: true }).notNull(),
    endedAt: timestamp({ withTimezone: true }),
    /** Optional reason when someone ends a session before its final phase. */
    endNote: text(),
    /** Quick, deliberately lightweight end check-in (1 = low, 5 = high). */
    checkinFocus: integer(),
    checkinEnergy: integer(),
    checkinNextStep: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("study_sessions_user_started_idx").on(t.userId, t.startedAt),
    index("study_sessions_user_status_idx").on(t.userId, t.status),
    index("study_sessions_preset_idx").on(t.presetId),
    index("study_sessions_task_idx").on(t.taskId),
    /** One foreground timer per person; completed history is unrestricted. */
    uniqueIndex("study_sessions_one_active_per_user_uq")
      .on(t.userId)
      .where(sql`${t.status} in ('running', 'paused')`),
  ],
);
