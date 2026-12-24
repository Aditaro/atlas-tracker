import "server-only";

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { studyPresets, studySessions } from "@/db/schema";
import type { StudyMethod, TimerPlan } from "@/lib/study-timer";

/**
 * Server reads for the study timer.
 *
 * An active session is deliberately a small, exact snapshot of durable state.
 * The browser can reconstruct its live clock from `phaseEndsAt` without a
 * polling endpoint, while finished sessions use a lean summary for history.
 */

export type StudyPreset = {
  id: string;
  name: string;
  focusSeconds: number | null;
  shortBreakSeconds: number | null;
  longBreakSeconds: number | null;
  cyclesBeforeLongBreak: number | null;
  plannedFocusBlocks: number | null;
  theme: "timelapse" | "minimal" | "high_contrast";
  defaultMethod: StudyMethod | null;
  breakReminder: boolean;
  archived: boolean;
  sort: number;
};

export type ActiveStudySession = {
  id: string;
  presetId: string | null;
  taskId: string | null;
  intention: string;
  notes: string | null;
  method: StudyMethod | null;
  plan: TimerPlan;
  status: "running" | "paused";
  currentPhaseIndex: number;
  phaseStartedAt: Date | null;
  phaseEndsAt: Date | null;
  pausedRemainingSeconds: number | null;
  currentPhaseElapsedSeconds: number;
  focusSecondsElapsed: number;
  breakSecondsElapsed: number;
  pauseCount: number;
  startedAt: Date;
};

export type StudySessionSummary = {
  id: string;
  presetId: string | null;
  presetName: string | null;
  taskId: string | null;
  intention: string;
  method: StudyMethod | null;
  status: "completed" | "cancelled";
  focusSecondsElapsed: number;
  breakSecondsElapsed: number;
  pauseCount: number;
  startedAt: Date;
  endedAt: Date | null;
  checkinFocus: number | null;
  checkinEnergy: number | null;
  checkinNextStep: string | null;
};

/** Reusable modes in their display order. Archived modes are history-only. */
export async function getStudyPresets(
  userId: string,
  { includeArchived = false }: { includeArchived?: boolean } = {},
): Promise<StudyPreset[]> {
  return db
    .select({
      id: studyPresets.id,
      name: studyPresets.name,
      focusSeconds: studyPresets.focusSeconds,
      shortBreakSeconds: studyPresets.shortBreakSeconds,
      longBreakSeconds: studyPresets.longBreakSeconds,
      cyclesBeforeLongBreak: studyPresets.cyclesBeforeLongBreak,
      plannedFocusBlocks: studyPresets.plannedFocusBlocks,
      theme: studyPresets.theme,
      defaultMethod: studyPresets.defaultMethod,
      breakReminder: studyPresets.breakReminder,
      archived: studyPresets.archived,
      sort: studyPresets.sort,
    })
    .from(studyPresets)
    .where(
      includeArchived
        ? eq(studyPresets.userId, userId)
        : and(eq(studyPresets.userId, userId), eq(studyPresets.archived, false)),
    )
    .orderBy(asc(studyPresets.archived), asc(studyPresets.sort), asc(studyPresets.name));
}

/**
 * The partial unique index makes this at most one row. We still filter by the
 * authenticated owner: knowing a UUID must never reveal another person's
 * in-progress intention or timing data.
 */
export async function getActiveStudySession(
  userId: string,
): Promise<ActiveStudySession | null> {
  const [session] = await db
    .select({
      id: studySessions.id,
      presetId: studySessions.presetId,
      taskId: studySessions.taskId,
      intention: studySessions.intention,
      notes: studySessions.notes,
      method: studySessions.method,
      plan: studySessions.planJson,
      status: studySessions.status,
      currentPhaseIndex: studySessions.currentPhaseIndex,
      phaseStartedAt: studySessions.phaseStartedAt,
      phaseEndsAt: studySessions.phaseEndsAt,
      pausedRemainingSeconds: studySessions.pausedRemainingSeconds,
      currentPhaseElapsedSeconds: studySessions.currentPhaseElapsedSeconds,
      focusSecondsElapsed: studySessions.focusSecondsElapsed,
      breakSecondsElapsed: studySessions.breakSecondsElapsed,
      pauseCount: studySessions.pauseCount,
      startedAt: studySessions.startedAt,
    })
    .from(studySessions)
    .where(
      and(
        eq(studySessions.userId, userId),
        inArray(studySessions.status, ["running", "paused"]),
      ),
    )
    .limit(1);

  // The schema only permits active values above; retaining this guard keeps
  // the public return type narrow if a hand-edited database has bad data.
  if (!session || (session.status !== "running" && session.status !== "paused")) return null;
  const status = session.status;
  return { ...session, status };
}

/**
 * Completed/cancelled study history, newest first. The active session has its
 * own query so a history card cannot accidentally imply that a live timer has
 * ended. The bounded default keeps the phone's initial study screen small.
 */
export async function getRecentStudySessions(
  userId: string,
  { limit = 30 }: { limit?: number } = {},
): Promise<StudySessionSummary[]> {
  const safeLimit = Math.max(1, Math.min(Math.floor(limit), 100));
  return db
    .select({
      id: studySessions.id,
      presetId: studySessions.presetId,
      presetName: studyPresets.name,
      taskId: studySessions.taskId,
      intention: studySessions.intention,
      method: studySessions.method,
      status: studySessions.status,
      focusSecondsElapsed: studySessions.focusSecondsElapsed,
      breakSecondsElapsed: studySessions.breakSecondsElapsed,
      pauseCount: studySessions.pauseCount,
      startedAt: studySessions.startedAt,
      endedAt: studySessions.endedAt,
      checkinFocus: studySessions.checkinFocus,
      checkinEnergy: studySessions.checkinEnergy,
      checkinNextStep: studySessions.checkinNextStep,
    })
    .from(studySessions)
    .leftJoin(studyPresets, eq(studyPresets.id, studySessions.presetId))
    .where(
      and(
        eq(studySessions.userId, userId),
        inArray(studySessions.status, ["completed", "cancelled"]),
      ),
    )
    .orderBy(desc(studySessions.endedAt), desc(studySessions.startedAt))
    .limit(safeLimit)
    .then((rows) =>
      rows.filter(
        (row): row is StudySessionSummary =>
          row.status === "completed" || row.status === "cancelled",
      ),
    );
}
