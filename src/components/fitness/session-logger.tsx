"use client";

import { Plus, Trash2 } from "lucide-react";
import { ExercisePicker } from "@/components/fitness/exercise-picker";
import { PerSideHint, SetRow, type DraftRow } from "@/components/fitness/set-row";
import { useSessionLogger } from "@/components/fitness/use-session-logger";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { cn } from "@/lib/cn";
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

      {entries.length === 0 ? (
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
        <p className="mt-2 text-xs text-text-muted">
          Tick a set to finish the session.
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
      {/* Not disabled while a weight you just typed is saving, or this tap would be lost. */}
      <Button size="sm" className="mt-2 h-11" onClick={onAddSet} aria-label={`Add a set of ${entry.exerciseName}`}>
        <Plus className="size-4" aria-hidden />
        Add set
      </Button>
    </li>
  );
}
