"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Link2, Link2Off, Plus, Trash2 } from "lucide-react";
import { ExercisePicker } from "@/components/fitness/exercise-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import {
  POLICIES_FOR,
  POLICY_DESC,
  POLICY_NAME,
} from "@/lib/fitness/progression";
import { modeForKind, type ProgressionPolicy, type SetMode } from "@/lib/fitness/sets";
import {
  isLinkedUp,
  renumberGroups,
  toggleSupersetLink,
} from "@/lib/fitness/supersets";
import type { RoutineEntryInput } from "@/lib/fitness/shared";
import type { ExerciseRow, RoutinePlan } from "@/lib/queries/fitness";

/**
 * Building a routine.
 *
 * The order of the list is the order you work through, so position carries
 * real information and the list is drag-free but explicitly reorderable.
 *
 * Supersets are the one piece of structure worth drawing: members share a
 * LEFT RAIL, so a pair reads as one unit at a glance rather than as two rows
 * that happen to have a tag. Grouping is expressed as "work this with the one
 * above" — which is how you'd say it — rather than as a group number.
 */

type Row = RoutineEntryInput & {
  key: string;
  exerciseName: string;
  bodyweight: boolean;
  defaultMode: SetMode;
};

export function RoutineEditor({ initial }: { initial: RoutinePlan }) {
  const router = useRouter();

  const [name, setName] = useState(initial.name);
  const [policy, setPolicy] = useState<ProgressionPolicy>(initial.progressionPolicy);
  const [rows, setRows] = useState<Row[]>(() =>
    initial.entries.map((entry, index) => ({
      key: `${entry.exerciseId}-${index}`,
      exerciseName: entry.exerciseName,
      bodyweight: false,
      /*
       * What the EXERCISE would derive, not what this entry resolved to.
       *
       * `getRoutinePlan` already returns `row.mode ?? modeForKind(kind)`, so
       * seeding from it made `defaultMode` equal to the override whenever one
       * existed — and `toEntries`' "null when it matches the default" check
       * then wrote null every time, silently un-pinning a plank back to reps.
       */
      defaultMode: modeForKind(entry.exerciseKind),
      exerciseId: entry.exerciseId,
      mode: entry.target.mode,
      targetSets: entry.target.sets ?? 3,
      targetReps: entry.target.reps ?? null,
      targetWeightKg: entry.target.weightKg ?? null,
      targetDurationS: entry.target.durationS ?? null,
      targetDistanceM: entry.target.distanceM ?? null,
      perSide: entry.target.perSide ?? false,
      supersetGroup: entry.supersetGroup,
      progressionPolicy: entry.policy,
      incrementKg: entry.target.incrementKg ?? null,
      repsMin: entry.target.repsMin ?? null,
      repsMax: entry.target.repsMax ?? null,
      restSeconds: entry.restSeconds,
      notes: entry.notes,
    })),
  );
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (key: string, patch: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );

  const move = (index: number, delta: number) =>
    setRows((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  /**
   * Link a row to the one above it, or break the pair.
   *
   * Groups are renumbered from the list on every save, so an id never has to
   * be reused or reasoned about — a group of one dissolves itself, which is
   * what "unpair the only other member" should mean.
   */
  /** Both rows move — see src/lib/fitness/supersets.ts for why. */
  const toggleLink = (index: number) =>
    setRows((current) => toggleSupersetLink(current, index));

  const save = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/fitness/routines/${initial.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          progressionPolicy: policy,
          entries: toEntries(rows),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? "Couldn't save the routine");
      return body;
    },
    onSuccess: () => {
      router.push("/fitness/routines");
      router.refresh();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  return (
    <div className="pb-4">
      <Card className="mt-4 space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm focus:border-border-strong focus:outline-none"
          />
        </label>

        <div>
          <span className="mb-1 block text-sm font-medium">
            How the weights move
          </span>
          <div className="flex flex-wrap gap-2">
            {POLICIES_FOR.reps.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setPolicy(option)}
                aria-pressed={policy === option}
                className={cn(
                  "rounded-full border px-3 py-2 text-xs",
                  policy === option
                    ? "border-transparent bg-text text-bg"
                    : "border-border bg-surface-2 text-text-secondary hover:bg-surface-3",
                )}
              >
                {POLICY_NAME[option]}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-text-muted">{POLICY_DESC[policy]}</p>
        </div>
      </Card>

      <h2 className="mt-6 mb-2 text-sm font-semibold text-text-secondary">
        Exercises
      </h2>

      {rows.length === 0 ? (
        <Card>
          <p className="py-4 text-center text-sm text-text-muted">
            Nothing in this routine yet.
          </p>
        </Card>
      ) : (
        <ul className="space-y-2">
          {rows.map((row, index) => {
            const linkedUp = isLinkedUp(rows, index);
            const linkedDown = isLinkedUp(rows, index + 1);

            return (
              <li key={row.key} className="flex gap-2">
                {/* The superset rail. Members share one continuous line, so a
                    pair reads as a unit instead of two tagged rows. */}
                <span
                  aria-hidden
                  className={cn(
                    "w-[3px] shrink-0 rounded-full",
                    linkedUp || linkedDown ? "bg-body/60" : "bg-transparent",
                    linkedUp && !linkedDown && "rounded-t-none",
                    !linkedUp && linkedDown && "rounded-b-none",
                    linkedUp && linkedDown && "rounded-none",
                  )}
                />

                <div className="min-w-0 flex-1 rounded-card border border-border bg-surface p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {row.exerciseName}
                      </p>
                      {linkedUp ? (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-text-muted">
                          <Link2 className="size-3" />
                          worked with the one above
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 gap-0.5">
                      <IconButton
                        label="Move up"
                        onClick={() => move(index, -1)}
                        disabled={index === 0}
                      >
                        <ArrowUp className="size-4" />
                      </IconButton>
                      <IconButton
                        label="Move down"
                        onClick={() => move(index, 1)}
                        disabled={index === rows.length - 1}
                      >
                        <ArrowDown className="size-4" />
                      </IconButton>
                      <IconButton
                        label={linkedUp ? "Break the superset" : "Work with the one above"}
                        onClick={() => toggleLink(index)}
                        disabled={index === 0}
                      >
                        {linkedUp ? (
                          <Link2Off className="size-4" />
                        ) : (
                          <Link2 className="size-4" />
                        )}
                      </IconButton>
                      <IconButton
                        label={`Remove ${row.exerciseName}`}
                        onClick={() =>
                          setRows((current) =>
                            current.filter((other) => other.key !== row.key),
                          )
                        }
                      >
                        <Trash2 className="size-4" />
                      </IconButton>
                    </div>
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <NumberField
                      label="Sets"
                      integer
                      value={row.targetSets ?? null}
                      onChange={(value) => update(row.key, { targetSets: value })}
                    />
                    {row.mode === "time" ? (
                      <NumberField
                        label="Seconds"
                        integer
                        value={row.targetDurationS ?? null}
                        onChange={(value) =>
                          update(row.key, { targetDurationS: value })
                        }
                      />
                    ) : (
                      <div>
                        <NumberField
                          label="Reps"
                          integer
                          value={row.targetReps ?? null}
                          onChange={(value) => update(row.key, { targetReps: value })}
                        />
                        {/*
                          Per-side belongs to REPS — it is how they are counted
                          — so it sits under that field rather than competing
                          with the exercise name for width.
                        */}
                        <button
                          type="button"
                          onClick={() => update(row.key, { perSide: !row.perSide })}
                          aria-pressed={row.perSide ?? false}
                          className={cn(
                            "mt-1 w-full rounded py-0.5 text-[11px] transition-colors",
                            row.perSide
                              ? "bg-surface-3 text-text"
                              : "text-text-muted hover:text-text-secondary",
                          )}
                        >
                          per side
                        </button>
                      </div>
                    )}
                    <NumberField
                      label="kg"
                      value={row.targetWeightKg ?? null}
                      onChange={(value) =>
                        update(row.key, { targetWeightKg: value })
                      }
                    />
                  </div>

                  {/*
                    Behind a disclosure because most exercises never need any
                    of it — but without these the engine's double-progression
                    and bodyweight branches are unreachable, and a routine set
                    to "Double progression" silently degrades to a hardcoded
                    range of top-minus-two.
                  */}
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-text-muted">
                      More for this exercise
                    </summary>

                    <div className="mt-2 space-y-2">
                      <div>
                        <span className="mb-1 block text-[11px] text-text-muted">
                          Progression
                        </span>
                        {/*
                          Offered per MODE. `POLICIES_FOR.reps` excludes
                          "time", so a timed entry matched no option, rendered
                          as "same as the routine", and picking anything wrote
                          a reps policy that `policyFor` then demoted to "off".
                        */}
                        <select
                          value={row.progressionPolicy ?? ""}
                          onChange={(event) =>
                            update(row.key, {
                              progressionPolicy: (event.target.value ||
                                null) as ProgressionPolicy | null,
                            })
                          }
                          className="h-11 w-full rounded-lg border border-border bg-surface-2 px-2 text-sm focus:border-border-strong focus:outline-none"
                        >
                          <option value="">
                            Same as the routine ({POLICY_NAME[policy]})
                          </option>
                          {POLICIES_FOR[row.mode ?? row.defaultMode].map((option) => (
                            <option key={option} value={option}>
                              {POLICY_NAME[option]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <NumberField
                          label="Min reps"
                          integer
                          value={row.repsMin ?? null}
                          onChange={(value) => update(row.key, { repsMin: value })}
                        />
                        <NumberField
                          label="Max reps"
                          integer
                          value={row.repsMax ?? null}
                          onChange={(value) => update(row.key, { repsMax: value })}
                        />
                        <NumberField
                          label="Step kg"
                          value={row.incrementKg ?? null}
                          onChange={(value) => update(row.key, { incrementKg: value })}
                        />
                      </div>

                      <p className="text-[11px] text-text-muted">
                        A rep range is what double progression works up through,
                        and what tells bodyweight work when to add a set instead
                        of another rep. Leave the step blank to use the default
                        for this body part.
                      </p>

                      <NumberField
                        label="Rest seconds"
                        integer
                        value={row.restSeconds ?? null}
                        onChange={(value) => update(row.key, { restSeconds: value })}
                      />
                    </div>
                  </details>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {rows.some((row) => row.perSide) ? (
        <p className="mt-2 text-xs text-text-muted">
          Per-side exercises are logged as the total, and the target steps in
          twos so it never lands on a number one side can&apos;t have.
        </p>
      ) : null}

      <Button className="mt-3 w-full" onClick={() => setPicking(true)}>
        <Plus className="size-4" />
        Add an exercise
      </Button>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-critical">
          {error}
        </p>
      ) : null}

      <Button
        variant="primary"
        size="lg"
        className="mt-6 w-full"
        disabled={save.isPending || name.trim() === ""}
        onClick={() => save.mutate()}
      >
        {save.isPending ? "Saving…" : "Save routine"}
      </Button>

      <p className="mt-2 text-xs text-text-muted">
        Changing a routine only changes what you do next. Sessions already
        logged keep the targets they were given.
      </p>

      <ExercisePicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(exercise: ExerciseRow) => {
          const mode = modeForKind(exercise.kind);
          setRows((current) => [
            ...current,
            {
              key: `${exercise.id}-${current.length}-${Date.now()}`,
              exerciseName: exercise.name,
              bodyweight: exercise.bodyweight,
              defaultMode: mode,
              exerciseId: exercise.id,
              mode,
              targetSets: 3,
              targetReps: mode === "reps" ? 8 : null,
              targetWeightKg: null,
              targetDurationS: mode === "time" ? 45 : null,
              targetDistanceM: null,
              perSide: false,
              supersetGroup: null,
              progressionPolicy: null,
              incrementKg: null,
              repsMin: null,
              repsMax: null,
              restSeconds: null,
              notes: null,
            },
          ]);
          setPicking(false);
        }}
      />
    </div>
  );
}

/**
 * The rows as the API wants them, with superset groups RENUMBERED from the
 * final order.
 *
 * Renumbering rather than carrying ids through means a group id is never
 * stale, and a group left with one member after a reorder or a removal
 * dissolves itself — which is what "unpair" should mean, without anywhere
 * having to special-case it.
 */
function toEntries(rows: Row[]): RoutineEntryInput[] {
  const groups = renumberGroups(rows);

  return rows.map((row, index) => ({
    exerciseId: row.exerciseId,
    /*
     * Null when it matches what the exercise's own kind would derive.
     *
     * `routine_exercises.mode` means "override how this logs", so writing the
     * resolved value back would turn every entry into an explicit pin and a
     * later catalogue correction would never reach the routine.
     */
    mode: row.mode === row.defaultMode ? null : row.mode,
    targetSets: row.targetSets,
    targetReps: row.targetReps,
    targetWeightKg: row.targetWeightKg,
    targetDurationS: row.targetDurationS,
    targetDistanceM: row.targetDistanceM,
    perSide: row.perSide,
    supersetGroup: groups[index],
    progressionPolicy: row.progressionPolicy,
    incrementKg: row.incrementKg,
    repsMin: row.repsMin,
    repsMax: row.repsMax,
    restSeconds: row.restSeconds,
    notes: row.notes,
  }));
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex size-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}

/**
 * A numeric field that edits locally and commits on blur.
 *
 * Controlled straight off a number makes a decimal unenterable: "82." goes
 * through `Number()` back to "82", the point disappears, and the next digit
 * gives 825 — so an 82.5 kg target simply cannot be set. `integer` also
 * rounds on commit, because `targetReps` is an int in the schema and a stray
 * decimal there 400s the whole save behind a generic "check the form".
 */
function NumberField({
  label,
  value,
  integer,
  onChange,
}: {
  label: string;
  value: number | null;
  integer?: boolean;
  onChange: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState(value == null ? "" : String(value));
  const [lastValue, setLastValue] = useState(value);
  if (lastValue !== value) {
    setLastValue(value);
    setDraft(value == null ? "" : String(value));
  }

  const commit = () => {
    const raw = draft.trim();
    if (raw === "") {
      if (value !== null) onChange(null);
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setDraft(value == null ? "" : String(value));
      return;
    }
    const next = integer ? Math.round(parsed) : parsed;
    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-text-muted">
        {label}
      </span>
      <input
        inputMode="decimal"
        value={draft}
        placeholder="—"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        data-numeric
        className="h-11 w-full rounded-lg border border-border bg-surface-2 px-2 text-center text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none"
      />
    </label>
  );
}
