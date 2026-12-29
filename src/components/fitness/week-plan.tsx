"use client";

import { Check, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useWeekPlan, type PlanChange } from "@/components/fitness/use-week-plan";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Rows } from "@/components/ui/rows";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { PlannedDay, RoutineSummary } from "@/lib/queries/fitness";
import { LOCALE } from "@/lib/dates";

/**
 * The week, seven cells across. Solid is a workout you logged, outlined is planned and not done, flat is rest. Today has
 * a ring. So the plan and what came of it are on one line.
 */

const DAY_INITIAL = ["S", "M", "T", "W", "T", "F", "S"];
/** Monday-first, matching how the strip and the rest of the app read a week. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function WeekPlan({
  initial,
  routines,
}: {
  initial: PlannedDay[];
  routines: RoutineSummary[];
}) {
  const { days, editing, error, pending, change, edit, close } = useWeekPlan(initial);

  const planned = days.filter((day) => day.routineId).length;
  const done = days.filter((day) => day.logged).length;

  return (
    <div className="panels mt-3 space-y-4">
      <div><Card className="cut-card">
        <h2 className="font-sans text-[0.8125rem] text-text-secondary">This week</h2>
        <p className="mb-3 font-display text-2xl font-bold">{planned === 0 ? "Nothing planned yet" : `${done} of ${planned} done`}</p>
        <ul className="flex gap-1">
          {days.map((day) => (
            <li key={day.date} className="min-w-0 flex-1">
              {/* The strip is about THIS week, so it moves one day. */}
              <button type="button" onClick={() => edit(day, "once")} aria-label={`${dayLabel(day.date)}, ${describe(day)}. Change.`} className="press flex w-full flex-col items-center gap-1">
                <span className={cn("text-xs", day.isToday ? "font-semibold text-text" : "text-text-muted")}>{DAY_INITIAL[day.weekday]}</span>
                {/* The cell. Solid = logged, outlined = planned, flat = rest. */}
                <span
                  aria-hidden
                  className={cn(
                    "h-12 w-full rounded-[3px] border",
                    day.isToday && "ring-1 ring-accent ring-offset-2 ring-offset-surface",
                    day.logged ? "border-transparent bg-body" : day.routineId ? "border-body" : "border-transparent bg-surface-3",
                  )}
                />
                <span className="block h-4 w-full truncate text-center text-xs text-text-secondary">{day.rest ? "Rest" : day.routineName}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[0.8125rem] text-text-muted">Filled means you trained. An outline is still ahead of you. Tap a day to change just that one.</p>
      </Card></div>

      {/* Two questions, two shapes. Above is THIS week, planned against done. Below is the week that repeats, so a tap
          here starts on "Every Monday" and a tap above on "Just this day". */}
      <section>
        <CardHeader title="Every week" />
        <Rows className="-mt-2">
          {WEEK_ORDER.map((weekday) => {
            const day = days.find((d) => d.weekday === weekday);
            const scheduled = routines.find((routine) => routine.weekdays.includes(weekday));
            return (
              <li key={weekday}>
                <button type="button" onClick={() => { if (day) edit(day, "always"); }} className="press flex min-h-14 w-full items-center gap-3 text-left text-[0.9375rem]">
                  <span className="w-24 shrink-0 text-text-secondary">{weekdayName(weekday)}</span>
                  <span className={cn("min-w-0 flex-1 truncate", scheduled ? "font-medium" : "text-text-muted")}>{scheduled ? scheduled.name : "Nothing planned"}</span>
                  <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
                </button>
              </li>
            );
          })}
        </Rows>
        <p className="mt-3 text-[0.8125rem] text-text-muted">A day left empty is a rest day. Train on it anyway if you like.</p>
      </section>

      {editing ? (
        <DayEditor
          key={`${editing.day.date}-${editing.scope}`}
          day={editing.day}
          initialScope={editing.scope}
          routines={routines}
          pending={pending}
          error={error}
          onClose={close}
          onChange={change}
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
    <Sheet label={`Plan ${dayLabel(day.date)}`} onClose={onClose} className="mb-4">
      <div className="p-4">
        <h2 className="font-display text-xl font-bold">{dayLabel(day.date)}</h2>
        <p className="text-sm text-text-muted first-letter:uppercase">{describe(day)}</p>

        <div role="group" aria-label="Which days to change" className="segs mt-4">
          {([["once", "Just this day"], ["always", `Every ${weekdayName(day.weekday)}`]] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setScope(value)} aria-pressed={scope === value}>{label}</button>
          ))}
        </div>

        <Rows className="mt-3 max-h-72 overflow-y-auto">
          {routines.map((routine) => (
            <li key={routine.id}>
              <button type="button" disabled={pending} onClick={() => apply(routine.id)} className="press flex min-h-14 w-full items-center gap-3 text-left disabled:opacity-60">
                <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium">{routine.name}</span>
                {routine.id === day.routineId ? <span className="flex shrink-0 items-center gap-1 text-[0.8125rem] text-text-secondary"><Check className="size-4 text-body" aria-hidden />Planned</span> : null}
              </button>
            </li>
          ))}
        </Rows>

        {error ? <p role="alert" className="mt-2 text-sm text-critical">{error}</p> : null}

        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" disabled={pending} onClick={() => apply(null)}>{scope === "always" ? "No routine on this day" : "Rest that day"}</Button>
          {day.overridden && scope === "once" ? <Button type="button" disabled={pending} onClick={() => onChange({ date: day.date, routineId: null, clear: true })}>Back to the weekly plan</Button> : null}
          <Button type="button" variant="ghost" className="ml-auto" onClick={onClose}>Close</Button>
        </div>
      </div>
    </Sheet>
  );
}

/* --------------------------------------------------------------- copy */

function describe(day: PlannedDay): string {
  if (day.logged) return "trained";
  if (day.rest) return "rest day";
  if (day.routineName) return day.isPast ? `${day.routineName}, not done` : day.routineName;
  return "nothing planned";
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
