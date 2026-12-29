"use client";

import { Plus, Trash2 } from "lucide-react";
import { ExercisePicker } from "@/components/fitness/exercise-picker";
import { PerSideHint, SetHeads, SetRow, type DraftRow } from "@/components/fitness/set-row";
import { useSessionLogger } from "@/components/fitness/use-session-logger";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";
import { MODULES } from "@/config/modules";
import { displayEffort, SCALE_NAME, type EffortScale } from "@/lib/fitness/effort";
import { formatKg } from "@/lib/fitness/format";
import { isWarmup } from "@/lib/fitness/sets";
import type { WorkoutDetail, WorkoutEntryView } from "@/lib/queries/fitness";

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

/** The live session. What it does lives in use-session-logger.ts. */
export function SessionLogger({
  initial,
  workoutId,
}: {
  initial: WorkoutDetail;
  workoutId: string;
}) {
  const {
    entries, performed, volume, effortScale, setEffortScale, picking, setPicking, error,
    writingEntryId, writeSet, addSet, adding, addExercise, removeExercise, finishing, finish, discarding, discard,
  } = useSessionLogger({ initial, workoutId });

  return (
    <div className="pb-4">
      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="text-sm text-text-secondary">
          <span data-numeric className="mr-1.5 font-display text-4xl leading-none font-bold text-text">{performed}</span>
          set{performed === 1 ? "" : "s"} done{volume > 0 ? <span data-numeric className="block">{formatKg(volume)} lifted</span> : null}
        </p>
        <div role="group" aria-label="Effort" className="segs w-32 shrink-0">
          {(["rir", "rpe"] as const).map((scale) => <button key={scale} type="button" onClick={() => setEffortScale(scale)} aria-pressed={effortScale === scale}>{SCALE_NAME[scale]}</button>)}
        </div>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={MODULES.fitness.icon}
          family="body"
          message="Add your first exercise. It comes filled in from the last time you did it."
          action={<Button variant="primary" onClick={() => setPicking(true)}><Plus className="size-4" aria-hidden />Add an exercise</Button>}
        />
      ) : (
        <ul className="mt-4 space-y-3">
          {entries.map((entry) => (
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
              busy={writingEntryId === entry.id}
              onWrite={(row) => writeSet(entry, row)}
              onAddSet={() => addSet(entry.id)}
              onRemove={() => removeExercise(entry.id)}
            />
          ))}
        </ul>
      )}

      {entries.length > 0 ? (
        <Button
          variant="ghost"
          size="lg"
          className="mt-3 w-full"
          onClick={() => setPicking(true)}
          disabled={adding}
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
          disabled={performed === 0 || finishing}
          onClick={finish}
        >
          {finishing ? "Finishing…" : "Finish"}
        </Button>
        {performed === 0 ? (
          <Button
            variant="ghost"
            size="lg"
            disabled={discarding}
            onClick={discard}
          >
            Discard
          </Button>
        ) : null}
      </div>

      {performed === 0 ? (
        <p className="mt-2 text-[0.8125rem] text-text-muted">
          Tick a set to finish the workout.
        </p>
      ) : null}

      <ExercisePicker
        open={picking}
        busy={adding}
        onClose={() => setPicking(false)}
        onPick={addExercise}
      />
    </div>
  );
}

function EntryCard({
  entry,
  effortScale,
  busy,
  onWrite,
  onAddSet,
  onRemove,
}: {
  entry: WorkoutEntryView;
  effortScale: EffortScale;
  busy: boolean;
  onWrite: (row: DraftRow) => void;
  onAddSet: () => void;
  onRemove: () => void;
}) {
  const rows = labelSets(entry, effortScale);
  // Bodyweight work has no load to enter — a push-up should not ask for a
  // weight nobody was going to type.
  const showWeight = entry.mode !== "cardio" && !entry.bodyweight;

  return (
    <li className="rounded-2xl border border-border-strong bg-surface p-3">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h2 className="py-1 text-base font-semibold text-pretty">{entry.exerciseName}</h2>
          {/* Why this number: a suggestion you can't check is one you stop trusting. */}
          {entry.target?.why ? <p className="text-[0.8125rem] text-text-muted">{entry.target.why}</p> : null}
        </div>
        <button type="button" onClick={onRemove} aria-label={`Remove ${entry.exerciseName}`} className="press -mt-1 -mr-1 grid size-11 shrink-0 place-items-center rounded-lg text-text-muted hover:text-text">
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>

      <SetHeads mode={entry.mode} showWeight={showWeight} effortScale={effortScale} />
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.setIndex}>
            <SetRow
              row={row}
              mode={entry.mode}
              showWeight={showWeight}
              effortScale={effortScale}
              disabled={busy}
              onChange={(fieldKey, value) => onWrite({ ...row, [fieldKey]: value })}
              onToggle={() => onWrite({ ...row, completed: !row.completed })}
            />
            <PerSideHint reps={row.reps} perSide={entry.perSide} />
          </li>
        ))}
      </ul>
      {/* Not disabled while a weight you just typed is saving, or this tap would be lost. */}
      <Button size="lg" className="mt-3 w-full" onClick={onAddSet} aria-label={`Add a set of ${entry.exerciseName}`}>
        <Plus className="size-5" aria-hidden />
        Add set
      </Button>
    </li>
  );
}
