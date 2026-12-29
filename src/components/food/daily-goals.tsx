"use client";

import Link from "next/link";
import { useId } from "react";
import { GOALS, useMacroForm } from "@/components/food/use-macro-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { Meter } from "@/components/ui/rows";
import { cn } from "@/lib/cn";
import { LOCALE, weekdayName, type DateString } from "@/lib/dates";
import {
  macroWords,
  NUTRIENT_LABEL,
  NUTRIENT_UNIT,
  type NutrientKey,
  type TypedDay,
} from "@/lib/nutrition/macros";
import type { MacroGoal, MacroWeekDay } from "@/lib/queries/nutrition";

type Goals = Partial<Record<NutrientKey, number | null>>;

/** Today against your goals: the one that needs you most in words, then each of them. Red is never used for a miss. */
export function TodayGoals({ today, targets, children }: { today: MacroWeekDay; targets: Goals; children?: React.ReactNode }) {
  return (
    <div className="cut-card bg-surface p-4">
      <h2 className="font-sans text-[0.8125rem] text-text-secondary">Daily goals</h2>
      <p className="font-display text-[1.75rem] leading-9 font-bold text-balance">{macroWords(today.totals, targets) ?? "No goals yet"}</p>
      {GOALS.some((key) => targets[key] != null) ? (
        <ul className="mt-3 space-y-3">
          {GOALS.filter((key) => targets[key] != null).map((key) => <GoalRow key={key} nutrient={key} amount={today.totals[key]} target={targets[key]!} hit={today.hit[key]} />)}
        </ul>
      ) : null}
      {children}
    </div>
  );
}

/** Today's goals and the last seven days at a glance. */
export function DailyGoals({ week, targets }: { week: MacroWeekDay[]; targets: Goals }) {
  if (!GOALS.some((key) => targets[key] != null)) return (
    <section aria-label="Daily goals" className="flex items-center justify-between gap-3">
      <p className="text-sm text-text-secondary">Set a goal for calories or protein, and what&apos;s left shows up here.</p>
      <Link href="/food/targets" className={buttonVariants({ size: "sm", className: "shrink-0" })}>Set goals</Link>
    </section>
  );
  return (
    <TodayGoals today={week[week.length - 1]} targets={targets}>
      <ol aria-label="Last 7 days" className="mt-5 flex justify-between gap-1">
        {week.map((day) => <DayMarkOf key={day.date} day={day} />)}
      </ol>
    </TodayGoals>
  );
}

function GoalRow({ nutrient, amount, target, hit }: { nutrient: MacroGoal; amount: number | null; target: number; hit: boolean | null }) {
  const unit = NUTRIENT_UNIT[nutrient], label = NUTRIENT_LABEL[nutrient], gap = Math.round(target - (amount ?? 0));
  const status = amount == null ? "Not logged yet" : hit ? "Hit" : gap >= 0 ? `${number(gap)} ${unit} to go` : `Over by ${number(-gap)} ${unit}`;
  return (
    <li>
      <p className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
        <span><span className="font-medium">{label}</span> <span data-numeric className="text-[0.8125rem] text-text-muted">{number(amount ?? 0)} of {number(target)} {unit}</span></span>
        <span data-numeric className={cn("shrink-0 text-[0.8125rem]", hit ? "font-semibold text-body" : "text-text-secondary")}>{status}</span>
      </p>
      <Meter filled={amount ?? 0} of={target} label={`Goal for ${label.toLowerCase()}`} className="bg-body" />
    </li>
  );
}

const number = (n: number) => Math.round(n).toLocaleString(LOCALE);

function DayMarkOf({ day }: { day: MacroWeekDay }) {
  const state = day.allHit ? "all" : Object.values(day.totals).some((value) => value != null) ? "some" : "none";
  const text = { all: "All goals hit", some: "Some goals hit", none: "Nothing recorded" }[state];
  const weekday = weekdayName(day.date);
  return (
    <li className="flex min-w-0 flex-1 flex-col items-center gap-1 text-xs text-text-muted">
      <span aria-hidden className={cn("h-5 w-full rounded-[3px]", state === "all" ? "bg-body" : state === "some" ? "bg-body/40" : "bg-surface-3")} />
      <span aria-hidden className="capitalize">{weekday.slice(0, 3)}</span>
      <span className="sr-only">{weekday} {Number(day.date.slice(8))}: {text}</span>
    </li>
  );
}

/**
 * Type a day's totals in from another app. Self-contained on purpose: it
 * takes the two days and what is already typed for them, and saves itself.
 */
export function MacroForm({
  today,
  yesterday,
  initial,
  folded = false,
}: {
  today: DateString;
  yesterday: DateString;
  initial: Record<DateString, TypedDay | null>;
  /** Start closed: today is being logged another way. */
  folded?: boolean;
}) {
  const id = useId();
  const { date, pick, draft, setField, badNumber, canSave, typed, save, clear, error, pending } = useMacroForm(today, initial);

  return (
    // Folds itself away once today is filled in.
    <details open={initial[today] == null && !folded} className="rounded-card bg-surface px-4 py-2">
      <summary className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-semibold">
        <span className="flex-1">Food totals</span>
        <span className="text-[0.8125rem] font-normal text-text-muted">{initial[today] == null ? "Copy from HealthifyMe" : "Filled in"}</span>
      </summary>
      <p className="mb-3 text-[0.8125rem] text-text-muted">From any food app. They replace the foods logged here for that day.</p>

      <div role="group" aria-label="Which day" className="segs mb-4">
        {[["Today", today], ["Yesterday", yesterday]].map(([label, value]) => <button key={value} type="button" aria-pressed={date === value} onClick={() => pick(value)}>{label}</button>)}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {GOALS.map((field) => (
          <div key={field}>
            <label htmlFor={`${id}-${field}`} className="text-sm font-medium">
              {NUTRIENT_LABEL[field]} ({NUTRIENT_UNIT[field]})
            </label>
            <input
              id={`${id}-${field}`}
              inputMode="decimal"
              data-numeric
              value={draft[field]}
              onChange={(event) => setField(field, event.target.value)}
              className={cn(INPUT_CLASS, "text-base font-medium")}
            />
          </div>
        ))}
      </div>

      {badNumber ? (
        <p className="mt-2 text-xs text-text-muted">Use numbers only, like 1800 or 92.5.</p>
      ) : null}

      <div className="mt-4 mb-2 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={save}
          disabled={pending || !canSave}
          className="flex-1"
        >
          {pending ? "Saving…" : "Save"}
        </Button>
        {typed ? (
          <Button type="button" variant="ghost" size="lg" onClick={clear} disabled={pending}>
            Clear
          </Button>
        ) : null}
      </div>

      <FormError error={error} />
    </details>
  );
}
