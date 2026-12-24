import "server-only";

import { workoutExercises, workoutSets } from "@/db/schema";
import { newId } from "@/lib/ids";
import { musclesOf } from "@/lib/fitness/muscles";
import {
  applyPrescription,
  nextPrescription,
  type Prescription,
} from "@/lib/fitness/progression";
import {
  buildSets,
  type ExerciseKind,
  type ProgressionPolicy,
  type SessionTarget,
} from "@/lib/fitness/sets";
import { getExerciseHistories, lastCompletedSets } from "@/lib/queries/fitness";

/**
 * Turning a plan into a session that opens already filled in.
 *
 * Three things happen per exercise, in this order, and the order matters:
 *
 *  1. `nextPrescription()` reads the whole history and decides the target.
 *  2. `applyPrescription()` folds that into the routine's target — and the
 *     RESULT is what gets stored in `workout_exercises.target_json`. Storing
 *     the routine's untouched target instead would mean a session judged
 *     against a number it was never actually asked to hit.
 *  3. `buildSets()` copies last session's sets by position into the rows.
 *
 * Runs on the server so a session is complete the moment it is created — the
 * phone then has the whole thing cached, which is what the offline outbox
 * needs. Every function it calls is browser-portable, so the same computation
 * could be done client-side later without a rewrite.
 */

export type EntrySpec = {
  exerciseId: string;
  exerciseKind: ExerciseKind;
  bodyPart: string | null;
  targetMuscle: string | null;
  secondaryMuscles: string[];
  sort: number;
  supersetGroup?: number | null;
  notes?: string | null;
  /** The plan, before progression has an opinion about it. */
  target: SessionTarget;
  /** Entry-level override. Null inherits `routinePolicy`. */
  policy?: ProgressionPolicy | null;
  routinePolicy?: ProgressionPolicy | null;
};

export type PreparedEntry = {
  entry: typeof workoutExercises.$inferInsert;
  sets: (typeof workoutSets.$inferInsert)[];
  prescription: Prescription;
};

export async function prepareEntries(
  userId: string,
  workoutId: string,
  specs: readonly EntrySpec[],
): Promise<PreparedEntry[]> {
  if (specs.length === 0) return [];

  // One query for every exercise in the routine, not one per exercise. The
  // session being created is excluded so it never becomes its own history.
  const histories = await getExerciseHistories(
    userId,
    specs.map((spec) => spec.exerciseId),
    { excludeWorkoutId: workoutId },
  );

  return specs.map((spec) => {
    const history = histories.get(spec.exerciseId) ?? [];

    const prescription = nextPrescription(history, {
      ...spec.target,
      bodyPart: spec.bodyPart,
      policy: spec.policy ?? undefined,
      routinePolicy: spec.routinePolicy ?? undefined,
    });

    const target = applyPrescription(spec.target, prescription);
    const draft = buildSets(target, lastCompletedSets(history));

    const entryId = newId();

    return {
      prescription,
      entry: {
        id: entryId,
        workoutId,
        exerciseId: spec.exerciseId,
        sort: spec.sort,
        supersetGroup: spec.supersetGroup ?? null,
        notes: spec.notes ?? null,
        targetJson: target,
        // Captured now, so a custom exercise deleted later still contributes
        // correctly to the muscle map for the sessions it was part of.
        muscleSnapshotJson: musclesOf({
          targetMuscle: spec.targetMuscle,
          secondaryMuscles: spec.secondaryMuscles,
          bodyPart: spec.bodyPart,
        }),
      },
      sets: draft.map((set) => ({
        id: newId(),
        workoutExerciseId: entryId,
        setIndex: set.setIndex,
        kind: set.kind,
        reps: set.reps,
        weightKg: set.weightKg,
        distanceM: set.distanceM,
        durationS: set.durationS,
        // Drafted, not performed. Everything downstream reads `completed`, so
        // an unticked row is correctly a miss until you tick it.
        completed: false,
      })),
    };
  });
}
