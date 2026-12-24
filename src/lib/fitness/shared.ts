/**
 * shared.ts — the wire shapes, validated once.
 *
 * One zod schema per payload, imported by BOTH the client that sends it and
 * the route handler that receives it, so validation cannot drift between them.
 * Mirrors src/lib/habits-shared.ts.
 *
 * BROWSER-PORTABLE — zod runs in both places, which is the point.
 */
import { z } from "zod";

import { isValidDateString } from "@/lib/dates";
import { parseTags } from "@/lib/voice-shared";
import type { SessionTarget, SetMode } from "./sets";

const uuid = z.string().uuid();

/** Weights are `numeric(8,3)` kg — a measurement, not money. */
const weightKg = z.number().min(0).max(1000);
const reps = z.number().int().min(0).max(1000);
const durationS = z.number().int().min(0).max(86_400);
const distanceM = z.number().int().min(0).max(1_000_000);

export const setKindSchema = z.enum(["normal", "warmup", "drop", "failure"]);
export const setModeSchema = z.enum(["reps", "time", "cardio"]);
export const effortScaleSchema = z.enum(["rir", "rpe"]);
export const progressionPolicySchema = z.enum([
  "off",
  "linear",
  "greyskull",
  "double",
  "time",
]);

/**
 * Start a session.
 *
 * `id` comes from the client so a retried or replayed create lands on the same
 * workout instead of starting a second one — the contract from
 * src/app/api/habits/route.ts.
 */
export const createWorkoutSchema = z.object({
  id: uuid.optional(),
  /** Null or absent = freestyle: an empty session you fill as you go. */
  routineId: uuid.nullish(),
  /** The day it counts for. Defaults to the user's local today. */
  date: z.string().refine(isValidDateString, "Expected YYYY-MM-DD").optional(),
  name: z.string().trim().max(120).optional(),
});
export type CreateWorkoutInput = z.infer<typeof createWorkoutSchema>;

/**
 * Write one set.
 *
 * The hot path — one request per tick — and idempotent by construction:
 * `workout_sets` is unique on (workout_exercise_id, set_index), so a re-sent
 * set updates the row it already wrote rather than stacking a second one.
 */
export const upsertSetSchema = z.object({
  workoutExerciseId: uuid,
  setIndex: z.number().int().min(0).max(200),
  kind: setKindSchema.default("normal"),
  reps: reps.nullish(),
  weightKg: weightKg.nullish(),
  distanceM: distanceM.nullish(),
  durationS: durationS.nullish(),
  /** The rating, in whichever scale `effortScale` names. */
  effort: z.number().min(0).max(10).nullish(),
  effortScale: effortScaleSchema.nullish(),
  completed: z.boolean(),
});
export type UpsertSetInput = z.infer<typeof upsertSetSchema>;

/** Add an exercise mid-session. */
export const addEntrySchema = z.object({
  id: uuid.optional(),
  exerciseId: uuid,
  /** Overrides how it is logged, when the exercise's own kind is wrong for it. */
  mode: setModeSchema.optional(),
  /** How many rows to open with. Prefill decides what is in them. */
  sets: z.number().int().min(1).max(20).default(3),
});
export type AddEntryInput = z.infer<typeof addEntrySchema>;

/** Rename, annotate, or finish. */
export const patchWorkoutSchema = z.object({
  name: z.string().trim().max(120).nullish(),
  notes: z.string().trim().max(2000).nullish(),
  perceivedEffort: z.number().int().min(1).max(10).nullish(),
  /**
   * Ends the session: stamps `ended_at`, writes any personal records, and
   * awards XP once. Safe to send twice — the XP row's
   * (source_type, source_id, reason) is unique.
   */
  finish: z.boolean().optional(),
});
export type PatchWorkoutInput = z.infer<typeof patchWorkoutSchema>;

/** "How did it feel?" on the 1–10 effort scale the rest of the app already uses. */
export const EFFORTS = [{ value: 2, label: "Easy" }, { value: 4, label: "Good" }, { value: 6, label: "Solid" }, { value: 8, label: "Hard" }, { value: 10, label: "Wiped out" }] as const;

/** A workout written as text. Either the text or a name (from a routine) is enough. */
export const workoutNoteSchema = z.object({
  id: uuid,
  date: z.string().refine(isValidDateString, "Pick a real date"),
  name: z.string().trim().max(120).nullish(),
  notes: z.string().trim().max(4000).default(""),
  effort: z.number().int().min(1).max(10).nullish(),
  tags: z.string().max(300).default("").transform(parseTags),
  routineId: uuid.nullish(),
  saveRoutine: z.boolean().default(false),
}).refine((w) => w.notes || w.name, "Write what you did, or pick a routine")
  .refine((w) => !w.saveRoutine || w.name, "Give the routine a name so you can find it again");

/* --------------------------------------------------------------- targets */

/**
 * `workout_exercises.target_json` as it comes back off the wire.
 *
 * Parsed rather than cast: this column is written by us but read by
 * progression, and a hand-edited or half-migrated row must degrade to "no
 * target" instead of crashing a session that is otherwise fine.
 */
export const sessionTargetSchema = z.object({
  mode: setModeSchema,
  sets: z.number().int().min(0).max(200).optional(),
  reps: reps.optional(),
  weightKg: weightKg.optional(),
  durationS: durationS.optional(),
  distanceM: distanceM.optional(),
  perSide: z.boolean().optional(),
  repsMin: reps.optional(),
  repsMax: reps.optional(),
  incrementKg: weightKg.optional(),
  policy: progressionPolicySchema.optional(),
  why: z.string().max(300).optional(),
});

/** Null for anything that does not parse — a legal state, never a throw. */
export function readTarget(value: unknown): SessionTarget | null {
  const parsed = sessionTargetSchema.safeParse(value);
  return parsed.success ? (parsed.data as SessionTarget) : null;
}

/** How an entry logs, given its stored target and the exercise's own kind. */
export function targetMode(
  target: SessionTarget | null,
  fallback: SetMode,
): SetMode {
  return target?.mode ?? fallback;
}

/* -------------------------------------------------------------- routines */

export const createRoutineSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Give it a name").max(120),
  notes: z.string().trim().max(1000).optional().nullable(),
  progressionPolicy: progressionPolicySchema.default("linear"),
});
export type CreateRoutineInput = z.infer<typeof createRoutineSchema>;

/** One exercise in a routine, as the editor holds it. */
export const routineEntrySchema = z.object({
  exerciseId: uuid,
  mode: setModeSchema.nullish(),
  targetSets: z.number().int().min(1).max(20).nullish(),
  targetReps: reps.nullish(),
  targetWeightKg: weightKg.nullish(),
  targetDurationS: durationS.nullish(),
  targetDistanceM: distanceM.nullish(),
  perSide: z.boolean().optional(),
  /** Entries sharing a value are worked back-to-back as one unit. */
  supersetGroup: z.number().int().min(0).max(50).nullish(),
  progressionPolicy: progressionPolicySchema.nullish(),
  incrementKg: weightKg.nullish(),
  repsMin: reps.nullish(),
  repsMax: reps.nullish(),
  restSeconds: z.number().int().min(0).max(3600).nullish(),
  notes: z.string().trim().max(300).nullish(),
});
export type RoutineEntryInput = z.infer<typeof routineEntrySchema>;

export const patchRoutineSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  notes: z.string().trim().max(1000).nullish(),
  progressionPolicy: progressionPolicySchema.optional(),
  /** Replaces the whole list — see the route's comment for why. */
  entries: z.array(routineEntrySchema).max(60).optional(),
});
export type PatchRoutineInput = z.infer<typeof patchRoutineSchema>;

/* ---------------------------------------------------------------- import */

/**
 * A parsed export, on its way to the server.
 *
 * The CSV is read on the DEVICE and only the structured result is sent: a
 * 4 MB export never travels just to be told it is unreadable, and you see what
 * will land before anything is written.
 */
/*
 * Deliberately LOOSER than the live-logging schemas.
 *
 * `reps` is an integer in the database, but a single fractional rep somewhere
 * in a fifteen-year export must not reject the whole file behind "That file
 * couldn't be read" — this module's contract is that nothing is dropped
 * quietly, and rejecting everything is the loudest possible version of
 * dropping it. Whole-number fields are rounded on the way in instead.
 */
const rounded = (max: number) =>
  z.number().min(0).max(max).transform((value) => Math.round(value));

export const importSetSchema = z.object({
  setIndex: rounded(500),
  kind: setKindSchema.default("normal"),
  reps: rounded(1000).nullish(),
  weightKg: weightKg.nullish(),
  distanceM: rounded(1_000_000).nullish(),
  durationS: rounded(86_400).nullish(),
  rpe: z.number().min(0).max(10).nullish(),
});

export const importWorkoutSchema = z.object({
  date: z.string().refine(isValidDateString, "Expected YYYY-MM-DD"),
  name: z.string().trim().max(120).nullish(),
  exercises: z
    .array(
      z.object({
        exerciseName: z.string().trim().min(1).max(200),
        sets: z.array(importSetSchema).min(1).max(200),
      }),
    )
    .min(1)
    // FitNotes has no workout concept, so `groupWorkouts` folds a whole day
    // into one session — a busy day really can hold this many.
    .max(200),
});

export const importSchema = z.object({
  /** Which app it came from, for the summary. Not trusted for anything else. */
  source: z.enum(["hevy", "strong", "fitnotes", "unknown"]).default("unknown"),
  // A decade of daily training is about 3,600 sessions; past that something is
  // wrong with the file rather than with the lifter.
  workouts: z.array(importWorkoutSchema).min(1).max(4000),
});
export type ImportInput = z.infer<typeof importSchema>;
