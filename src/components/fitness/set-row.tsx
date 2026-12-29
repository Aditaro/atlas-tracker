"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { SCALE_NAME, type EffortScale } from "@/lib/fitness/effort";
import { perSideReps, type SetMode } from "@/lib/fitness/sets";

/**
 * One editable set row.
 *
 * Deliberately dumb: it holds no state and decides nothing. The logger owns
 * the session, so a row cannot drift out of step with the copy of it that
 * gets sent to the server.
 *
 * Inputs are `inputMode="decimal"` rather than `type="number"` — a number
 * input on Android brings up a keypad with no decimal point on some
 * keyboards, which makes 82.5 kg unenterable.
 *
 * They commit on BLUR, not on keystroke. Every commit is a request, and
 * typing "82.5" per-keystroke would fire four of them — three of which say
 * something you never meant ("8", "82", "82."). Ticking a set commits
 * immediately, because that one IS the gesture.
 */

export type DraftRow = {
  setIndex: number;
  label: string;
  isWarmup: boolean;
  reps: number | null;
  weightKg: number | null;
  durationS: number | null;
  distanceM: number | null;
  effort: number | null;
  completed: boolean;
};

type FieldKey = "weightKg" | "reps" | "durationS" | "distanceM" | "effort";

/** What each box is, once: the words inside a box go when a number is in it. */
export function SetHeads({ mode, showWeight, effortScale }: { mode: SetMode; showWeight: boolean; effortScale: EffortScale }) {
  const heads = mode === "cardio" ? ["Metres", "Seconds"] : [...(showWeight ? ["kg"] : []), mode === "time" ? "Seconds" : "Reps"];
  return <p aria-hidden className="mt-2 mb-1 flex gap-2 text-center text-xs text-text-muted"><span className="w-5 shrink-0" />{[...heads, SCALE_NAME[effortScale]].map((h) => <span key={h} className="min-w-0 flex-1">{h}</span>)}<span className="w-12 shrink-0" /></p>;
}

export function SetRow({
  row,
  mode,
  showWeight,
  effortScale,
  onChange,
  onToggle,
  disabled,
}: {
  row: DraftRow;
  mode: SetMode;
  /** Hidden for bodyweight work — there is no load to enter. */
  showWeight: boolean;
  effortScale: EffortScale;
  onChange: (field: FieldKey, value: number | null) => void;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const field = (
    key: FieldKey,
    placeholder: string,
    value: number | null,
    ariaLabel: string,
  ) => (
    <NumberField
      key={key}
      value={value}
      placeholder={placeholder}
      ariaLabel={`${ariaLabel}, set ${row.label}`}
      disabled={disabled}
      // Reps, seconds and metres are integers in the database. Without this,
      // typing 8.5 reps fails the schema and surfaces as "That set didn't
      // save. Check your connection." — which blames the network for a
      // rounding decision.
      integer={key !== "weightKg" && key !== "effort"}
      onCommit={(next) => onChange(key, next)}
    />
  );

  return (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          "w-5 shrink-0 text-center text-sm",
          row.isWarmup ? "text-text-muted" : "text-text-secondary",
        )}
      >
        {row.label}
      </span>

      {mode === "cardio" ? (
        <>
          {field("distanceM", "m", row.distanceM, "Distance in metres")}
          {field("durationS", "sec", row.durationS, "Duration in seconds")}
        </>
      ) : mode === "time" ? (
        <>
          {showWeight ? field("weightKg", "kg", row.weightKg, "Weight in kilograms") : null}
          {field("durationS", "sec", row.durationS, "Hold in seconds")}
        </>
      ) : (
        <>
          {showWeight ? field("weightKg", "kg", row.weightKg, "Weight in kilograms") : null}
          {field("reps", "reps", row.reps, "Reps")}
        </>
      )}

      {field("effort", SCALE_NAME[effortScale], row.effort, SCALE_NAME[effortScale])}

      {/* Big: this gets hit one-handed, mid-set. */}
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        aria-pressed={row.completed}
        aria-label={row.completed ? `Undo set ${row.label}` : `Complete set ${row.label}`}
        className={cn(
          "press grid size-12 shrink-0 place-items-center rounded-lg border",
          row.completed
            ? "border-transparent bg-body text-bg"
            : "border-border bg-surface-2 text-text-muted hover:bg-surface-3",
          "disabled:opacity-60",
        )}
      >
        <Check className="size-6" aria-hidden />
      </button>
    </div>
  );
}

/** "8 per side" under a unilateral row, so you never have to halve it yourself. */
export function PerSideHint({
  reps,
  perSide,
}: {
  reps: number | null;
  perSide: boolean;
}) {
  if (!perSide || !reps) return null;
  return (
    <p className="pt-0.5 pl-7 text-xs text-text-muted">
      {perSideReps(reps)} per side
    </p>
  );
}

/**
 * A numeric field that edits locally and commits on blur.
 *
 * Local state is what lets you type "82.5" without the half-typed values
 * being sent; the effect resyncs from the prop so a server correction (or an
 * optimistic rollback) still lands in the box.
 */
function NumberField({
  value,
  placeholder,
  ariaLabel,
  disabled,
  integer,
  onCommit,
}: {
  value: number | null;
  placeholder: string;
  ariaLabel: string;
  disabled?: boolean;
  integer?: boolean;
  onCommit: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState(value == null ? "" : String(value));

  // Resync when the value changes underneath us — a server correction, or an
  // optimistic rollback. React's documented "adjust state during render"
  // pattern rather than an effect: an effect here would cascade a second
  // render on every keystroke's worth of prop churn.
  const [lastValue, setLastValue] = useState(value);
  if (lastValue !== value) {
    setLastValue(value);
    setDraft(value == null ? "" : String(value));
  }

  const commit = () => {
    const raw = draft.trim().replace(",", "."); // some keypads only have a comma
    if (raw === "") {
      if (value !== null) onCommit(null);
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      // Not a number. Put the last good value back rather than saving junk.
      setDraft(value == null ? "" : String(value));
      return;
    }
    const next = integer ? Math.round(parsed) : parsed;
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <input
      inputMode="decimal"
      value={draft}
      placeholder={placeholder}
      aria-label={ariaLabel}
      disabled={disabled}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      data-numeric
      className={cn(
        "h-12 w-full min-w-0 rounded-lg border border-border bg-surface-2 px-1 text-center text-lg font-medium",
        "placeholder:text-sm placeholder:font-normal placeholder:text-text-muted",
        "disabled:opacity-60",
      )}
    />
  );
}
