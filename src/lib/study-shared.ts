/**
 * study-shared.ts — browser-portable validation for timer presets and state.
 *
 * These schemas are imported by both timer forms and route handlers. Keeping
 * the finite-versus-Flow invariant here prevents a client and server from
 * silently constructing different timer plans.
 */
import { z } from "zod";

import { STUDY_METHODS } from "@/lib/study-timer";

export const STUDY_TIMER_THEMES = [
  "timelapse",
  "minimal",
  "high_contrast",
] as const;

export const STUDY_SESSION_STATUSES = [
  "running",
  "paused",
  "completed",
  "cancelled",
] as const;

const positiveSeconds = z.number().int().min(60).max(43_200);

/** The editable timer settings saved on a preset. */
export const timerPresetShapeSchema = z
  .object({
    focusSeconds: positiveSeconds.nullable(),
    shortBreakSeconds: positiveSeconds.nullable(),
    longBreakSeconds: positiveSeconds.nullable(),
    cyclesBeforeLongBreak: z.number().int().min(2).max(96).nullable(),
    plannedFocusBlocks: z.number().int().min(1).max(96).nullable(),
  })
  .superRefine((value, context) => {
    const isFlow = value.focusSeconds === null || value.plannedFocusBlocks === null;
    if (isFlow) {
      if (
        value.focusSeconds !== null ||
        value.plannedFocusBlocks !== null ||
        value.shortBreakSeconds !== null ||
        value.longBreakSeconds !== null ||
        value.cyclesBeforeLongBreak !== null
      ) {
        context.addIssue({
          code: "custom",
          message: "A Flow preset leaves all timed blocks and breaks empty",
        });
      }
      return;
    }

    const longBreakPairIsComplete =
      value.longBreakSeconds !== null && value.cyclesBeforeLongBreak !== null;
    const longBreakPairIsEmpty =
      value.longBreakSeconds === null && value.cyclesBeforeLongBreak === null;
    if (!longBreakPairIsComplete && !longBreakPairIsEmpty) {
      context.addIssue({
        code: "custom",
        message: "A long break needs both its duration and cycle interval",
      });
    }
    if (value.shortBreakSeconds === null && !longBreakPairIsEmpty) {
      context.addIssue({
        code: "custom",
        message: "A long break needs short breaks enabled too",
      });
    }
  });
export type TimerPresetShapeInput = z.infer<typeof timerPresetShapeSchema>;

export const studyPresetInputSchema = timerPresetShapeSchema.extend({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Give this timer a name").max(80),
  theme: z.enum(STUDY_TIMER_THEMES).default("timelapse"),
  defaultMethod: z.enum(STUDY_METHODS).nullable().optional(),
  breakReminder: z.boolean().default(true),
});
export type StudyPresetInput = z.infer<typeof studyPresetInputSchema>;

export const timerPhaseSchema = z.object({
  index: z.number().int().min(0),
  kind: z.enum(["focus", "break"]),
  cycle: z.number().int().min(1),
  plannedSeconds: positiveSeconds.nullable(),
  isLongBreak: z.boolean(),
});

/** Immutable plan snapshot stored alongside each session. */
export const timerPlanSchema = z.object({
  phases: z.array(timerPhaseSchema).min(1).max(191),
  plannedFocusSeconds: z.number().int().min(0).nullable(),
  plannedBreakSeconds: z.number().int().min(0).nullable(),
});
export type TimerPlanInput = z.infer<typeof timerPlanSchema>;

const isoInstant = z.string().datetime({ offset: true });

/** Payload for starting a session. The route stamps all active timestamps. */
export const startStudySessionSchema = z.object({
  id: z.string().uuid().optional(),
  presetId: z.string().uuid().nullable().optional(),
  taskId: z.string().uuid().nullable().optional(),
  intention: z.string().trim().min(1, "Give this session a label").max(240),
  /** Optional working context, distinct from the label shown on the timer. */
  notes: z.string().trim().max(1_000).nullable().optional(),
  method: z.enum(STUDY_METHODS).nullable().optional(),
  plan: timerPlanSchema,
});
export type StartStudySessionInput = z.infer<typeof startStudySessionSchema>;

/**
 * State supplied by the active timer. Routes own authorization and legal
 * transitions; this only rejects malformed timestamps and counters.
 */
export const studySessionStateSchema = z.object({
  status: z.enum(STUDY_SESSION_STATUSES),
  currentPhaseIndex: z.number().int().min(0),
  phaseStartedAt: isoInstant.nullable(),
  phaseEndsAt: isoInstant.nullable(),
  pausedRemainingSeconds: z.number().int().min(0).nullable(),
  currentPhaseElapsedSeconds: z.number().int().min(0),
  focusSecondsElapsed: z.number().int().min(0),
  breakSecondsElapsed: z.number().int().min(0),
  pauseCount: z.number().int().min(0),
});
export type StudySessionStateInput = z.infer<typeof studySessionStateSchema>;

/** Optional five-second end check-in, stored only when the user supplies it. */
export const studySessionCheckinSchema = z.object({
  endNote: z.string().trim().max(500).nullable().optional(),
  checkinFocus: z.number().int().min(1).max(5).nullable().optional(),
  checkinEnergy: z.number().int().min(1).max(5).nullable().optional(),
  checkinNextStep: z.string().trim().max(500).nullable().optional(),
});
export type StudySessionCheckinInput = z.infer<typeof studySessionCheckinSchema>;

/** Intentional state changes; the server, never a once-per-second client tick, applies them. */
export const studySessionActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("add_time"), seconds: z.number().int().min(60).max(3_600) }),
  z.object({ action: z.literal("advance") }),
  z.object({ action: z.literal("finish"), early: z.boolean().default(false), checkin: studySessionCheckinSchema.optional() }),
]);
export type StudySessionAction = z.infer<typeof studySessionActionSchema>;
