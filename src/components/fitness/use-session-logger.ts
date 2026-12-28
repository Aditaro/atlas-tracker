"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DraftRow } from "@/components/fitness/set-row";
import { useClientValue } from "@/components/ui/use-client-value";
import { getJson, writeJson } from "@/lib/api-client";
import type { EffortScale } from "@/lib/fitness/effort";
import { completedWorkSets, volumeOf } from "@/lib/fitness/sets";
import type {
  ExerciseRow,
  WorkoutDetail,
  WorkoutEntryView,
} from "@/lib/queries/fitness";

const SCALE_STORAGE_KEY = "atlas.effortScale";

/** Which effort scale to ENTER in. A preference, not data — no migration. */
function useEffortScale(): [EffortScale, (scale: EffortScale) => void] {
  const [picked, setScale] = useState<EffortScale | null>(null);
  const stored = useClientValue<EffortScale>(() => (window.localStorage.getItem(SCALE_STORAGE_KEY) === "rpe" ? "rpe" : "rir"), "rir");
  const scale = picked ?? stored;
  return [
    scale,
    (next) => {
      setScale(next);
      window.localStorage.setItem(SCALE_STORAGE_KEY, next);
    },
  ];
}

/**
 * The live session's state.
 *
 * Follows HabitsCard's contract (src/components/today/habits-card.tsx): server
 * data seeds the cache so the first paint has no spinner, only the row you
 * touched moves optimistically, and the server's response is the truth —
 * totals and records are never guessed client-side.
 *
 * Every write goes to an endpoint that is idempotent on a natural key, so a
 * retry (or a replay from the offline outbox, once it exists) converges rather
 * than duplicating.
 */
export function useSessionLogger({ initial, workoutId }: { initial: WorkoutDetail; workoutId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const queryKey = ["workout", workoutId] as const;
  const base = `/api/fitness/workouts/${workoutId}`;
  const [effortScale, setEffortScale] = useEffortScale();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey,
    queryFn: () => getJson<WorkoutDetail>(base),
    initialData: initial,
  });

  /** Every write returns the recomputed session, so the response is the truth. */
  const replaceWith = (next: WorkoutDetail) =>
    queryClient.setQueryData(queryKey, next);

  const writeSet = useMutation({
    mutationFn: (vars: { entry: WorkoutEntryView; row: DraftRow }) =>
      writeJson<WorkoutDetail>(`${base}/sets`, "POST", {
        workoutExerciseId: vars.entry.id,
        setIndex: vars.row.setIndex,
        kind: vars.row.isWarmup ? "warmup" : "normal",
        reps: vars.row.reps,
        weightKg: vars.row.weightKg,
        durationS: vars.row.durationS,
        distanceM: vars.row.distanceM,
        // The value is whatever is on screen, and the scale is the one it
        // was on screen IN — so the pair always agree. Re-ticking a set that
        // was logged in the other scale rewrites both together, which is a
        // conversion rather than a reinterpretation.
        effort: vars.row.effort,
        effortScale: vars.row.effort == null ? null : effortScale,
        completed: vars.row.completed,
      }, "Could not save that set", false),

    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<WorkoutDetail>(queryKey);

      // Only the touched row moves. Volume and set counts are derived and
      // wait for the server — a wrong total that corrects itself a moment
      // later is worse than one that arrives a moment late.
      queryClient.setQueryData<WorkoutDetail>(queryKey, (old) =>
        old
          ? {
              ...old,
              entries: old.entries.map((entry) =>
                entry.id !== vars.entry.id
                  ? entry
                  : {
                      ...entry,
                      sets: entry.sets.map((set) =>
                        set.setIndex === vars.row.setIndex
                          ? {
                              ...set,
                              reps: vars.row.reps,
                              weightKg: vars.row.weightKg,
                              durationS: vars.row.durationS,
                              distanceM: vars.row.distanceM,
                              effort: vars.row.effort,
                              effortScale:
                                vars.row.effort == null ? null : effortScale,
                              completed: vars.row.completed,
                            }
                          : set,
                      ),
                    },
              ),
            }
          : old,
      );

      return { previous };
    },

    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      setError("That set didn't save. Check your connection and tap again.");
    },
    onSuccess: (payload) => {
      setError(null);
      replaceWith(payload);
    },
  });

  /**
   * One more set like the last. Read from the cache, not the screen: a weight typed a moment ago is there already.
   * Tapping twice before the reply writes the same position, so it can't add two.
   */
  function addSet(entryId: string) {
    const entry = queryClient.getQueryData<WorkoutDetail>(queryKey)?.entries.find((e) => e.id === entryId), last = entry?.sets.at(-1);
    if (!entry) return;
    writeSet.mutate({ entry, row: {
      setIndex: (last?.setIndex ?? -1) + 1, label: "", isWarmup: false, completed: false, effort: null,
      reps: last?.reps ?? null, weightKg: last?.weightKg ?? null, durationS: last?.durationS ?? null, distanceM: last?.distanceM ?? null,
    } });
  }

  const addExercise = useMutation({
    mutationFn: (exercise: ExerciseRow) =>
      writeJson<WorkoutDetail>(`${base}/exercises`, "POST", { exerciseId: exercise.id, sets: 3 }, "Could not add that", false),
    onSuccess: (payload) => {
      setError(null);
      setPicking(false);
      replaceWith(payload);
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const removeExercise = useMutation({
    mutationFn: (entryId: string) =>
      writeJson<WorkoutDetail>(`${base}/exercises/${entryId}`, "DELETE", undefined, "Could not remove that", "Removed"),
    onSuccess: (payload) => replaceWith(payload),
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const finish = useMutation({
    mutationFn: () => writeJson<unknown>(base, "PATCH", { finish: true }, "Could not finish", "Workout finished"),
    onSuccess: () => {
      // The finished session is a server-rendered read view. Refreshing hands
      // it back rather than keeping a stale live copy on screen.
      router.refresh();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const discard = useMutation({
    mutationFn: () => writeJson<unknown>(base, "DELETE", undefined, "Could not discard"),
    onSuccess: () => router.replace("/fitness"),
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  return {
    entries: data.entries,
    performed: data.entries.reduce((total, entry) => total + completedWorkSets(entry.sets), 0),
    volume: data.entries.reduce((total, entry) => total + volumeOf(entry.sets), 0),
    effortScale, setEffortScale,
    picking, setPicking,
    error,
    /** The entry being written, if one is. */
    writingEntryId: writeSet.isPending ? writeSet.variables.entry.id : null,
    writeSet: (entry: WorkoutEntryView, row: DraftRow) => writeSet.mutate({ entry, row }),
    addSet,
    adding: addExercise.isPending,
    addExercise: (exercise: ExerciseRow) => addExercise.mutate(exercise),
    removeExercise: (entryId: string) => removeExercise.mutate(entryId),
    finishing: finish.isPending,
    finish: () => finish.mutate(),
    discarding: discard.isPending,
    discard: () => discard.mutate(),
  };
}
