"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { ExercisePicker } from "@/components/fitness/exercise-picker";
import { PerSideHint, SetRow, type DraftRow } from "@/components/fitness/set-row";
import { useClientValue } from "@/components/ui/use-client-value";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { displayEffort, SCALE_NAME, type EffortScale } from "@/lib/fitness/effort";
import { formatKg } from "@/lib/fitness/format";
import { completedWorkSets, isWarmup, volumeOf } from "@/lib/fitness/sets";
import type {
  ExerciseRow,
  WorkoutDetail,
  WorkoutEntryView,
} from "@/lib/queries/fitness";

/**
 * The live session.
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
 * Number the work sets 1..n and label warm-ups "W".
 *
 * Not `setIndex + 1` — that is a storage position and counts the warm-ups, so
 * the first working set of a session with two of them renders as "set 3".
 */
function labelSets(entry: WorkoutEntryView, scale: EffortScale): DraftRow[] {
  let workNumber = 0;
  return entry.sets.map((set) => {
    /*
     * Effort is CONVERTED into whichever scale is on screen, never re-labelled.
     *
     * A set logged as RPE 8 means two reps left in the tank. Showing that raw
     * number under an "RIR" header — and then writing it back as `rir = 8` on
     * the next tick — would turn a near-maximal set into an easy one without
     * anybody touching it. Reading through RIR and converting back is what
     * lets a history that mixes the two scales stay on one axis.
     */
    return {
      setIndex: set.setIndex,
      label: isWarmup(set) ? "W" : String(++workNumber),
      isWarmup: isWarmup(set),
      reps: set.reps,
      weightKg: set.weightKg,
      durationS: set.durationS,
      distanceM: set.distanceM,
      // `SessionSet` names the stored value `effort`; the library reads the
      // column name it has in the database. Same number, one adapter.
      effort: displayEffort({ rpe: set.effort, effortScale: set.effortScale }, scale),
      completed: set.completed,
    };
  });
}

export function SessionLogger({
  initial,
  workoutId,
}: {
  initial: WorkoutDetail;
  workoutId: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const queryKey = ["workout", workoutId] as const;
  const [effortScale, setEffortScale] = useEffortScale();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey,
    queryFn: async (): Promise<WorkoutDetail> => {
      const response = await fetch(`/api/fitness/workouts/${workoutId}`);
      if (!response.ok) throw new Error("Could not load the session");
      return response.json();
    },
    initialData: initial,
  });

  /** Every write returns the recomputed session, so the response is the truth. */
  const replaceWith = (next: WorkoutDetail) =>
    queryClient.setQueryData(queryKey, next);

  const writeSet = useMutation({
    mutationFn: async (vars: {
      entry: WorkoutEntryView;
      row: DraftRow;
    }): Promise<WorkoutDetail> => {
      const response = await fetch(`/api/fitness/workouts/${workoutId}/sets`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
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
        }),
      });
      if (!response.ok) throw new Error("Could not save that set");
      return response.json();
    },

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

  const addExercise = useMutation({
    mutationFn: async (exercise: ExerciseRow): Promise<WorkoutDetail> => {
      const response = await fetch(
        `/api/fitness/workouts/${workoutId}/exercises`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ exerciseId: exercise.id, sets: 3 }),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? "Could not add that");
      return body;
    },
    onSuccess: (payload) => {
      setError(null);
      setPicking(false);
      replaceWith(payload);
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const removeExercise = useMutation({
    mutationFn: async (entryId: string): Promise<WorkoutDetail> => {
      const response = await fetch(
        `/api/fitness/workouts/${workoutId}/exercises/${entryId}`,
        { method: "DELETE" },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? "Could not remove that");
      return body;
    },
    onSuccess: (payload) => replaceWith(payload),
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const finish = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/fitness/workouts/${workoutId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ finish: true }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? "Could not finish");
      return body;
    },
    onSuccess: () => {
      // The finished session is a server-rendered read view. Refreshing hands
      // it back rather than keeping a stale live copy on screen.
      router.refresh();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const discard = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/fitness/workouts/${workoutId}`, {
        method: "DELETE",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? "Could not discard");
      return body;
    },
    onSuccess: () => router.replace("/fitness"),
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const writingEntryId = writeSet.isPending ? writeSet.variables?.entry.id : null;

  const performed = data.entries.reduce(
    (total, entry) => total + completedWorkSets(entry.sets),
    0,
  );
  const volume = data.entries.reduce(
    (total, entry) => total + volumeOf(entry.sets),
    0,
  );

  return (
    <div className="pb-4">
      <div className="mt-3 flex items-baseline gap-3">
        <p className="font-display text-3xl leading-none font-bold text-body">
          {performed}
          <span className="ml-1.5 text-xs font-normal text-text-muted">
            set{performed === 1 ? "" : "s"}
          </span>
        </p>
        {volume > 0 ? (
          <p data-numeric className="text-sm text-text-secondary">
            {formatKg(volume)}
          </p>
        ) : null}

        <div className="ml-auto flex items-center gap-1 text-xs">
          <span className="text-text-muted">Effort</span>
          {(["rir", "rpe"] as const).map((scale) => (
            <button
              key={scale}
              type="button"
              onClick={() => setEffortScale(scale)}
              aria-pressed={effortScale === scale}
              className={cn(
                "rounded px-2 py-1",
                effortScale === scale
                  ? "bg-surface-3 text-text"
                  : "text-text-muted hover:text-text-secondary",
              )}
            >
              {SCALE_NAME[scale]}
            </button>
          ))}
        </div>
      </div>

      {data.entries.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            message="Empty session. Add the first exercise — it'll arrive filled in from the last time you did it."
            action={
              <Button variant="primary" size="sm" onClick={() => setPicking(true)}>
                <Plus className="size-4" />
                Add an exercise
              </Button>
            }
          />
        </Card>
      ) : (
        <ul className="mt-4 space-y-3">
          {data.entries.map((entry) => (
            <EntryCard
              key={entry.id}
              entry={entry}
              effortScale={effortScale}
              /*
               * Scoped to the entry being written, not the whole session.
               * Disabling everything meant the hot-path gesture — type a
               * weight, then tap the tick — fired the blur commit on
               * pointerdown, which disabled the button before the click
               * landed, so the tick was swallowed and had to be tapped twice.
               */
              busy={writeSet.isPending && writingEntryId === entry.id}
              onWrite={(row) => writeSet.mutate({ entry, row })}
              onRemove={() => removeExercise.mutate(entry.id)}
            />
          ))}
        </ul>
      )}

      {data.entries.length > 0 ? (
        <Button
          className="mt-3 w-full"
          onClick={() => setPicking(true)}
          disabled={addExercise.isPending}
        >
          <Plus className="size-4" />
          Add an exercise
        </Button>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-critical">
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex gap-2">
        <Button
          variant="primary"
          size="lg"
          className="flex-1"
          disabled={performed === 0 || finish.isPending}
          onClick={() => finish.mutate()}
        >
          {finish.isPending ? "Finishing…" : "Finish"}
        </Button>
        {performed === 0 ? (
          <Button
            variant="ghost"
            size="lg"
            disabled={discard.isPending}
            onClick={() => discard.mutate()}
          >
            Discard
          </Button>
        ) : null}
      </div>

      {performed === 0 ? (
        <p className="mt-2 text-xs text-text-muted">
          Tick a set to finish the session.
        </p>
      ) : null}

      <ExercisePicker
        open={picking}
        busy={addExercise.isPending}
        onClose={() => setPicking(false)}
        onPick={(exercise) => addExercise.mutate(exercise)}
      />
    </div>
  );
}

function EntryCard({
  entry,
  effortScale,
  busy,
  onWrite,
  onRemove,
}: {
  entry: WorkoutEntryView;
  effortScale: EffortScale;
  busy: boolean;
  onWrite: (row: DraftRow) => void;
  onRemove: () => void;
}) {
  const rows = labelSets(entry, effortScale);
  // Bodyweight work has no load to enter — a push-up should not ask for a
  // weight nobody was going to type.
  const showWeight = entry.mode !== "cardio" && !entry.bodyweight;

  return (
    <li className="rounded-card border border-border bg-surface p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{entry.exerciseName}</p>
          {entry.target?.why ? (
            /* Why this number. A suggestion you can't audit is one you stop
               trusting — so the reason ships with the target, always. */
            <p className="mt-0.5 text-xs text-text-muted">{entry.target.why}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${entry.exerciseName}`}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-2 hover:text-text"
        >
          <Trash2 className="size-4" />
        </button>
      </div>

      <ul className="mt-2 space-y-1.5">
        {rows.map((row) => (
          <div key={row.setIndex}>
            <SetRow
              row={row}
              mode={entry.mode}
              showWeight={showWeight}
              effortScale={effortScale}
              disabled={busy}
              onChange={(fieldKey, value) =>
                onWrite({ ...row, [fieldKey]: value })
              }
              onToggle={() => onWrite({ ...row, completed: !row.completed })}
            />
            <PerSideHint reps={row.reps} perSide={entry.perSide} />
          </div>
        ))}
      </ul>
    </li>
  );
}
