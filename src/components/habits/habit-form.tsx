"use client";

import { useHabitForm } from "@/components/habits/use-habit-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { BREAK_MODES } from "@/lib/break-habits";
import {
  DIFFICULTIES,
  DIFFICULTY_XP,
  WEEKDAY_LABELS,
  type HabitFormValues,
} from "@/lib/habits-shared";
import { HABIT_EXAMPLES } from "@/lib/examples";
import { LOCALE } from "@/lib/dates";
import { AREA_KEYS, AREAS, type Area } from "@/lib/progress";
import { cn } from "@/lib/cn";

/** One form for creating and editing. */
export function HabitForm({
  initial,
  example,
}: {
  initial?: HabitFormValues;
  /** A key from HABIT_EXAMPLES; only used when creating. */
  example?: string;
}) {
  const {
    editing, startedFromExample, values, set, applyExample, toggleWeekday,
    measured, setMeasured, suggestion, acceptSuggestion, error, pending, onSubmit, cancel,
  } = useHabitForm({ initial, example });
  const weekdays =
    values.schedule.kind === "weekdays" ? values.schedule.weekdays : [];

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      {editing ? null : (
        <Card className="space-y-3">
          <p className="text-sm text-text-secondary">Start from an example</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(HABIT_EXAMPLES).map(([key, picked]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyExample(key)}
                className="min-h-11 rounded-full border border-border bg-surface-2 px-3 text-sm text-text-secondary transition-colors hover:bg-surface-3"
              >
                {picked.label}
              </button>
            ))}
          </div>
        </Card>
      )}

      <Card className="space-y-4">
        <Field label="Name" htmlFor="name">
          <input
            id="name"
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            required
            maxLength={80}
            autoFocus={!editing && !startedFromExample}
            placeholder={values.kind === "break" ? "Smoking" : "Read 10 pages"}
            className={inputClass}
          />
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-sm text-text-secondary">
            Habit type
          </legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["build", "Build a habit"],
                ["break", "Break a habit"],
              ] as const
            ).map(([kind, label]) => (
              <button
                key={kind}
                type="button"
                aria-pressed={values.kind === kind}
                onClick={() => set("kind", kind)}
                className={cn(
                  "h-11 rounded-lg border px-3 text-sm transition-colors",
                  values.kind === kind
                    ? "border-accent bg-accent/10 text-text"
                    : "border-border bg-surface-2 text-text-secondary hover:bg-surface-3",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        {values.kind === "break" ? (
          <fieldset>
            <legend className="mb-1.5 text-sm text-text-secondary">
              How do you want to break it?
            </legend>
            <div className="flex flex-wrap gap-2">
              {BREAK_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={values.breakMode === mode}
                  onClick={() => set("breakMode", mode)}
                  className={cn(
                    "h-11 rounded-lg border px-3 text-sm capitalize transition-colors",
                    values.breakMode === mode
                      ? "border-accent bg-accent/10 text-text"
                      : "border-border bg-surface-2 text-text-secondary hover:bg-surface-3",
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-text-muted">
              {values.breakMode === "limit"
                ? "Count each occurrence against a daily cap."
                : "Count clean days between slips."}
            </p>
            {values.breakMode === "limit" ? (
              <div className="mt-3">
                <Field label="Daily cap" htmlFor="daily-cap">
                  <input
                    id="daily-cap"
                    type="number"
                    min={1}
                    max={100000}
                    step={1}
                    required
                    value={values.dailyCap ?? ""}
                    onChange={(e) => set("dailyCap", Number(e.target.value))}
                    className={inputClass}
                  />
                </Field>
              </div>
            ) : null}
          </fieldset>
        ) : null}

        {values.kind === "build" ? (
        <fieldset>
          <legend className="mb-1.5 text-sm text-text-secondary">
            How often
          </legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["daily", "Every day"],
                ["weekdays", "Certain days"],
                ["times_per_week", "A few times a week"],
              ] as const
            ).map(([kind, label]) => (
              <button
                key={kind}
                type="button"
                aria-pressed={values.schedule.kind === kind}
                onClick={() =>
                  set(
                    "schedule",
                    kind === "daily"
                      ? { kind: "daily" }
                      : kind === "weekdays"
                        ? { kind: "weekdays", weekdays: [1, 2, 3, 4, 5] }
                        : { kind: "times_per_week", timesPerWeek: 3 },
                  )
                }
                className={cn(
                  "h-11 rounded-lg border px-3 text-sm transition-colors",
                  values.schedule.kind === kind
                    ? "border-accent bg-accent/10 text-text"
                    : "border-border bg-surface-2 text-text-secondary hover:bg-surface-3",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {values.schedule.kind === "weekdays" ? (
            <div className="mt-3 flex gap-1.5">
              {WEEKDAY_LABELS.map((label, day) => {
                const on = weekdays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Day ${day}`}
                    onClick={() => toggleWeekday(day)}
                    className={cn(
                      "size-11 rounded-lg border text-sm transition-colors",
                      on
                        ? "border-transparent text-accent-ink"
                        : "border-border bg-surface-2 text-text-muted",
                    )}
                    style={on ? { background: "var(--f-habits)" } : undefined}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ) : null}

          {values.schedule.kind === "times_per_week" ? (
            <div className="mt-3 flex items-center gap-3">
              <input
                type="range"
                min={1}
                max={7}
                value={values.schedule.timesPerWeek}
                onChange={(e) =>
                  set("schedule", {
                    kind: "times_per_week",
                    timesPerWeek: Number(e.target.value),
                  })
                }
                className="flex-1 accent-[var(--f-habits)]"
              />
              <span data-numeric className="w-16 text-sm text-text-secondary">
                {values.schedule.timesPerWeek}× / week
              </span>
            </div>
          ) : null}
        </fieldset>
        ) : null}
      </Card>

      {values.kind === "build" ? (
      <Card className="space-y-4">
        <Field label="When? (optional)" htmlFor="cue">
          <input id="cue" value={values.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={120} placeholder="After I brush my teeth" className={inputClass} />
          <p className="mt-1.5 text-xs text-text-muted">Tying it to something you already do makes it easier to keep.</p>
        </Field>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={measured}
            onChange={(e) => setMeasured(e.target.checked)}
            className="size-5"
          />
          I want to measure it, not just tick it off
        </label>

        {suggestion ? (
          <Button
            type="button"
            size="sm"
            onClick={acceptSuggestion}
          >
            Track the amount: {suggestion.value.toLocaleString(LOCALE)}{" "}
            {suggestion.unit}
          </Button>
        ) : null}

        {measured ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount" htmlFor="target">
              <input
                id="target"
                type="number"
                min={0.001}
                step="any"
                value={values.targetValue}
                onChange={(e) => set("targetValue", Number(e.target.value))}
                className={inputClass}
              />
            </Field>
            <Field label="Unit" htmlFor="unit">
              <input
                id="unit"
                value={values.unit ?? ""}
                onChange={(e) => set("unit", e.target.value)}
                placeholder="minutes"
                maxLength={24}
                className={inputClass}
              />
            </Field>
          </div>
        ) : null}
      </Card>
      ) : null}

      {values.kind === "build" ? (
      <Card>
        <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">More options</summary>
        <fieldset className="mt-2">
          <legend className="mb-1.5 text-sm text-text-secondary">
            How hard is it?
          </legend>
          <div className="flex flex-wrap gap-2">
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={values.difficulty === d}
                onClick={() => set("difficulty", d)}
                className={cn(
                  "h-11 rounded-lg border px-3 text-sm capitalize transition-colors",
                  values.difficulty === d
                    ? "border-accent bg-accent/10 text-text"
                    : "border-border bg-surface-2 text-text-secondary hover:bg-surface-3",
                )}
              >
                {d}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-text-muted">
            Worth <span data-numeric>{DIFFICULTY_XP[values.difficulty]}</span> XP
            each time you do it.
          </p>
        </fieldset>
        <label htmlFor="area" className="mt-4 block text-sm text-text-secondary">Counts towards</label>
        <select id="area" value={values.area ?? ""} onChange={(e) => set("area", (e.target.value || undefined) as Area | undefined)} className={INPUT_CLASS}>
          {editing ? null : <option value="">Work it out from the name</option>}
          {AREA_KEYS.map((a) => <option key={a} value={a}>{AREAS[a].label}</option>)}
        </select>
        </details>
      </Card>
      ) : null}

      <FormError error={error} />

      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="lg" disabled={pending}>
          {pending ? "Saving…" : editing ? "Save changes" : "Create habit"}
        </Button>
        <Button type="button" size="lg" onClick={cancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const inputClass =
  "h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent";

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm text-text-secondary">
        {label}
      </label>
      {children}
    </div>
  );
}
