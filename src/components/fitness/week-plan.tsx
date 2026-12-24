"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { cn } from "@/lib/cn";
import type { PlannedDay, RoutineSummary } from "@/lib/queries/fitness";
import { LOCALE } from "@/lib/dates";

/**
 * The week, drawn in the spine's grammar.
 *
 * Seven cells across, body hue, 2px corners, `ring-accent` on today — the same
 * vocabulary as DaySpine, because both answer "what did this stretch of days
 * look like" and someone who has learned one should not have to learn the
 * other.
 *
 * It extends the spine's own rule that today renders hollow because it has not
 * happened yet, into three states:
 *
 *   solid     a session was logged
 *   outlined  planned, not done
 *   flat      rest, or nothing planned
 *
 * So the strip shows the plan and what actually came of it on one axis. A plan
 * you never compare against what you did is just a wish.
 */

const DAY_INITIAL = ["S", "M", "T", "W", "T", "F", "S"];
/** Monday-first, matching how the strip and the rest of the app read a week. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

type PlanChange =
  | { weekday: number; routineId: string | null }
  | { date: string; routineId: string | null; clear?: boolean };

export function WeekPlan({
  initial,
  routines,
}: {
  initial: PlannedDay[];
  routines: RoutineSummary[];
}) {
  const router = useRouter();
  const [days, setDays] = useState(initial);
  /** Which day is open, and which question the section that opened it asks. */
  const [editing, setEditing] = useState<
    { day: PlannedDay; scope: "once" | "always" } | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const change = useMutation({
    mutationFn: async (payload: PlanChange) => {
      const response = await fetch("/api/fitness/plan", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? "Couldn't change the plan");
      return body as PlannedDay[];
    },
    onSuccess: (next) => {
      setDays(next);
      setEditing(null);
      setError(null);
      router.refresh();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const planned = days.filter((day) => day.routineId).length;
  const done = days.filter((day) => day.logged).length;

  return (
    <div>
      <div className="mt-4 mb-2 flex items-baseline justify-between gap-2">
        <p className="text-sm text-text-secondary">This week</p>
        <p className="text-xs text-text-muted">
          {planned === 0
            ? "nothing planned yet"
            : `${done} of ${planned} done`}
        </p>
      </div>

      <ul className="flex gap-[3px]">
        {days.map((day) => (
          <li key={day.date} className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                // The strip is about THIS week, so it moves one day.
                setEditing({ day, scope: "once" });
                setError(null);
              }}
              aria-label={`${dayLabel(day.date)} — ${describe(day)}. Change.`}
              className="group flex w-full flex-col items-center gap-1"
            >
              <span
                className={cn(
                  "text-[11px]",
                  day.isToday ? "text-text" : "text-text-muted",
                )}
              >
                {DAY_INITIAL[day.weekday]}
              </span>

              {/* The cell. Solid = logged, outlined = planned, flat = rest. */}
              <span
                aria-hidden
                className={cn(
                  "h-12 w-full rounded-[3px] border transition-colors",
                  day.isToday && "ring-1 ring-accent/70 ring-offset-1 ring-offset-bg",
                  day.logged
                    ? "border-transparent"
                    : day.routineId
                      ? "border-body/70 bg-transparent"
                      : "border-transparent bg-surface-3",
                )}
                style={
                  day.logged ? { background: "var(--f-body)" } : undefined
                }
              />

              <span
                className={cn(
                  "block w-full truncate text-center text-[10px]",
                  day.routineId ? "text-text-secondary" : "text-text-muted",
                )}
              >
                {day.rest ? "rest" : (shortName(day.routineName) ?? "—")}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-xs text-text-muted">
        Filled means you trained. An outline is still ahead of you. Tap a day to
        move just that one.
      </p>

      {/*
        Two different questions, so two different shapes.
        The strip above is THIS week — plan against what actually happened.
        The list below is the week itself, the thing that repeats. Editing one
        moves a single day; editing the other changes every Monday from now on.
      */}
      <h2 className="mt-8 mb-2 text-sm font-semibold text-text-secondary">
        Every week
      </h2>
      <ul className="space-y-1.5">
        {WEEK_ORDER.map((weekday) => {
          const day = days.find((d) => d.weekday === weekday);
          const scheduled = routines.find(
            (routine) => routine.weekdays.includes(weekday),
          );

          return (
            <li key={weekday}>
              <button
                type="button"
                onClick={() => {
                  // This section IS the repeating week, so it defaults to
                  // changing every Monday — which is what the heading above
                  // it says. Defaulting to "just this day" here made the list
                  // quietly do the opposite of what it promised.
                  if (day) {
                    setEditing({ day, scope: "always" });
                    setError(null);
                  }
                }}
                className="flex w-full items-center gap-3 rounded-card border border-border bg-surface px-3 py-2.5 text-left transition-colors hover:bg-surface-2"
              >
                <span className="w-20 shrink-0 text-sm text-text-secondary">
                  {weekdayName(weekday)}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate text-sm",
                    scheduled ? "font-medium" : "text-text-muted",
                  )}
                >
                  {scheduled ? scheduled.name : "Nothing scheduled"}
                </span>
                {scheduled ? (
                  <span className="shrink-0 text-xs text-text-muted">
                    {scheduled.exerciseCount} ex
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-xs text-text-muted">
        A day left empty is a rest day by default — nothing is scheduled, and
        nothing goes wrong if you train anyway.
      </p>

      {editing ? (
        <DayEditor
          key={`${editing.day.date}-${editing.scope}`}
          day={editing.day}
          initialScope={editing.scope}
          routines={routines}
          pending={change.isPending}
          error={error}
          onClose={() => setEditing(null)}
          onChange={change.mutate}
        />
      ) : null}
    </div>
  );
}

/**
 * Changing one day asks a question the weekly plan can't: is this a permanent
 * change to every Monday, or just this Monday? Both are offered, named for
 * what they do rather than for the table they write to.
 */
function DayEditor({
  day,
  initialScope,
  routines,
  pending,
  error,
  onClose,
  onChange,
}: {
  day: PlannedDay;
  /** Which question the section that opened this was asking. */
  initialScope: "once" | "always";
  routines: RoutineSummary[];
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onChange: (payload: PlanChange) => void;
}) {
  const [scope, setScope] = useState<"once" | "always">(initialScope);

  const apply = (routineId: string | null) =>
    onChange(
      scope === "always"
        ? { weekday: day.weekday, routineId }
        : { date: day.date, routineId },
    );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-card border border-border bg-surface p-4">
        <p className="font-display text-lg font-bold">{dayLabel(day.date)}</p>
        <p className="mt-0.5 text-xs text-text-muted">{describe(day)}</p>

        <div className="mt-4 flex gap-1 rounded-lg bg-surface-2 p-1">
          {(
            [
              ["once", "Just this day"],
              ["always", `Every ${weekdayName(day.weekday)}`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setScope(value)}
              aria-pressed={scope === value}
              className={cn(
                "flex-1 rounded px-2 py-2 text-xs",
                scope === value
                  ? "bg-surface text-text"
                  : "text-text-muted hover:text-text-secondary",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">
          {routines.map((routine) => (
            <li key={routine.id}>
              <button
                type="button"
                disabled={pending}
                onClick={() => apply(routine.id)}
                className={cn(
                  "w-full rounded-lg border p-3 text-left text-sm transition-colors disabled:opacity-60",
                  routine.id === day.routineId
                    ? "border-body bg-surface-2"
                    : "border-border bg-surface-2 hover:bg-surface-3",
                )}
              >
                <span className="block truncate font-medium">{routine.name}</span>
                <span className="block truncate text-xs text-text-muted">
                  {routine.exerciseCount} exercise
                  {routine.exerciseCount === 1 ? "" : "s"}
                </span>
              </button>
            </li>
          ))}
        </ul>

        {error ? (
          <p role="alert" className="mt-2 text-xs text-critical">
            {error}
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => apply(null)}
            className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs hover:bg-surface-3 disabled:opacity-60"
          >
            {scope === "always" ? "No routine on this day" : "Rest today"}
          </button>
          {day.overridden && scope === "once" ? (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                onChange({ date: day.date, routineId: null, clear: true })
              }
              className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs hover:bg-surface-3 disabled:opacity-60"
            >
              Back to the weekly plan
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-lg px-3 py-2 text-xs text-text-muted hover:text-text"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- copy */

function describe(day: PlannedDay): string {
  if (day.logged) return "trained";
  if (day.rest) return "rest day";
  if (day.routineName) return day.isPast ? `${day.routineName} — missed` : day.routineName;
  return "nothing planned";
}

/** Routines get long names; the strip has about six characters to work with. */
function shortName(name: string | null): string | null {
  if (!name) return null;
  return name.length > 8 ? `${name.slice(0, 7)}…` : name;
}

const WEEKDAYS = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];
const weekdayName = (weekday: number) => WEEKDAYS[weekday];

function dayLabel(date: string) {
  // Parsed as parts, never `new Date(string)` — that shifts the day across UTC.
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}
