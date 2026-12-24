"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { FormError, INPUT_CLASS, useAct } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { weekdayName, type DateString } from "@/lib/dates";
import {
  NUTRIENT_LABEL,
  NUTRIENT_UNIT,
  type NutrientKey,
  type TypedDay,
} from "@/lib/nutrition/macros";
import type { MacroGoal, MacroWeekDay } from "@/lib/queries/nutrition";

/**
 * Today against your four goals, and the last seven days at a glance.
 *
 * Colour is never the only signal, and red is never used for a miss: a goal
 * you did not hit says so in words, with the gap to close or the overshoot.
 */

const GOALS: MacroGoal[] = ["kcal", "proteinG", "carbsG", "fatG"];

type Targets = Partial<Record<NutrientKey, number | null>>;

export function DailyGoals({
  week,
  targets,
}: {
  week: MacroWeekDay[];
  targets: Targets;
}) {
  const today = week[week.length - 1];
  const hasTargets = GOALS.some((key) => targets[key] != null);

  return (
    <Card>
      <CardHeader title="Daily goals" accent="body" />

      {!hasTargets ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-text-muted">
            Set a calorie or macro target and today&apos;s progress shows up here.
          </p>
          <Link
            href="/food/targets"
            className={buttonVariants({ variant: "surface", size: "sm" })}
          >
            Set targets
          </Link>
        </div>
      ) : (
        <>
          <ul className="space-y-4">
            {GOALS.map((key) => (
              <GoalRow
                key={key}
                nutrient={key}
                amount={today.totals[key]}
                target={targets[key] ?? null}
                hit={today.hit[key]}
              />
            ))}
          </ul>

          <ol aria-label="Last 7 days" className="mt-5 flex justify-between gap-1">
            {week.map((day) => (
              <DayDot key={day.date} day={day} />
            ))}
          </ol>
        </>
      )}
    </Card>
  );
}

function GoalRow({
  nutrient,
  amount,
  target,
  hit,
}: {
  nutrient: MacroGoal;
  amount: number | null;
  target: number | null;
  hit: boolean | null;
}) {
  const unit = NUTRIENT_UNIT[nutrient];
  const label = NUTRIENT_LABEL[nutrient];

  if (target == null) {
    return (
      <li className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-text-muted">No target set</span>
      </li>
    );
  }

  const fraction = amount == null ? 0 : Math.min(1, amount / target);
  let status: string;
  if (amount == null) status = "Not logged yet";
  else if (hit) status = "Hit";
  else if (amount < target) status = `${Math.round(target - amount)} ${unit} to go`;
  else status = `Over by ${Math.round(amount - target)} ${unit}`;

  return (
    <li>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span data-numeric className="text-text-secondary">
          {amount == null ? "0" : Math.round(amount)} / {Math.round(target)} {unit}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs">
        <div
          aria-hidden
          className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-3"
        >
          <div
            className="grow-in h-full rounded-full bg-body transition-[width] duration-500"
            style={{ width: `${fraction * 100}%` }}
          />
        </div>
        <span className={cn("shrink-0", hit ? "font-semibold text-body" : "text-text-muted")}>
          {status}
        </span>
      </div>
    </li>
  );
}

function DayDot({ day }: { day: MacroWeekDay }) {
  const recorded = Object.values(day.totals).some((value) => value != null);
  const state = day.allHit ? "all" : recorded ? "some" : "none";
  const text = {
    all: "All goals hit",
    some: "Some goals hit",
    none: "Nothing recorded",
  }[state];
  const weekday = weekdayName(day.date);

  return (
    <li className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-[11px] text-text-muted">
      <span aria-hidden>{weekday.slice(0, 3)}</span>
      <span
        aria-hidden
        className={cn(
          "size-4 rounded-full",
          state === "all" && "bg-body",
          state === "some" && "border-2 border-body",
          state === "none" && "border border-border bg-surface-2",
        )}
      />
      <span className="sr-only">
        {weekday} {Number(day.date.slice(8))}: {text}
      </span>
    </li>
  );
}

type Draft = Record<MacroGoal, string>;

const toDraft = (day: TypedDay | null | undefined): Draft => ({
  kcal: day?.kcal == null ? "" : String(day.kcal),
  proteinG: day?.proteinG == null ? "" : String(day.proteinG),
  carbsG: day?.carbsG == null ? "" : String(day.carbsG),
  fatG: day?.fatG == null ? "" : String(day.fatG),
});

/**
 * Type a day's totals in from another app. Self-contained on purpose: it
 * takes the two days and what is already typed for them, and saves itself.
 */
export function MacroForm({
  today,
  yesterday,
  initial,
}: {
  today: DateString;
  yesterday: DateString;
  initial: Record<DateString, TypedDay | null>;
}) {
  const id = useId();
  const { act, error, pending } = useAct();
  const queryClient = useQueryClient();
  // The day's food list keeps its own copy of the totals.
  const refreshDay = () => queryClient.invalidateQueries({ queryKey: ["food", "day"] });
  const [date, setDate] = useState<DateString>(today);
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial[today]));

  const filled = GOALS.filter((field) => draft[field].trim() !== "");
  const badNumber = filled.some((field) => !Number.isFinite(Number(draft[field])));
  const typed = initial[date] != null;

  function pick(next: DateString) {
    setDate(next);
    setDraft(toDraft(initial[next]));
  }

  function save() {
    const figures = Object.fromEntries(
      GOALS.map((field) => [field, draft[field].trim() === "" ? null : Number(draft[field])]),
    );
    void act("/api/food/day", "PUT", { date, ...figures }, refreshDay);
  }

  function clear() {
    void act("/api/food/day", "DELETE", { date }, () => { setDraft(toDraft(null)); void refreshDay(); });
  }

  return (
    // Folds itself away once today is filled in.
    <details open={initial[today] == null} className="rounded-card border border-border bg-surface p-4">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-text-secondary">
        Food totals
        <span className="text-xs font-normal text-text-muted">{initial[today] == null ? "Copy from HealthifyMe" : "Filled in"}</span>
      </summary>
      <p className="mb-3 text-xs text-text-muted">From any food app. They replace the foods logged here for that day.</p>

      <div role="group" aria-label="Which day" className="mb-4 grid grid-cols-2 gap-2">
        {[
          { label: "Today", value: today },
          { label: "Yesterday", value: yesterday },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={date === option.value}
            onClick={() => pick(option.value)}
            className={cn(
              "h-11 rounded-lg border text-sm font-medium",
              date === option.value
                ? "border-border-strong bg-surface-3 text-text"
                : "border-border bg-surface-2 text-text-secondary",
            )}
          >
            {option.label}
          </button>
        ))}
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
              onChange={(event) =>
                setDraft((current) => ({ ...current, [field]: event.target.value }))
              }
              className={INPUT_CLASS}
            />
          </div>
        ))}
      </div>

      {badNumber ? (
        <p className="mt-2 text-xs text-text-muted">Use numbers only, like 1800 or 92.5.</p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={save}
          disabled={pending || filled.length === 0 || badNumber}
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
