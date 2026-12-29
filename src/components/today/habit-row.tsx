"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Moon, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INPUT_CLASS } from "@/components/ui/form";
import { DayDots } from "@/components/ui/rows";
import { cn } from "@/lib/cn";
import { amountDone, daysText, type DayState, type HabitRowData } from "@/lib/habits-shared";

/**
 * Streaks are framed against your own best, never against an ideal: "3 from
 * your best" is the sentence that makes someone open the app tomorrow. The run itself is the number beside it.
 * A broken streak is stated plainly and without red; nothing here scolds.
 */
function streakLine(data: HabitRowData) {
  const { currentStreak, longestStreak, streakUnit, weekProgress } = data;
  const unit = (n: number) =>
    streakUnit === "week" ? (n === 1 ? "week" : "weeks") : n === 1 ? "day" : "days";

  if (currentStreak === 0) {
    if (longestStreak > 0) {
      return `Best run ${longestStreak} ${unit(longestStreak)}, start another`;
    }
    // A weekly-quota habit can have plenty of history and still no completed
    // week. "Not started yet" would be a lie; the quota says more anyway.
    if (weekProgress) {
      return weekProgress.done >= weekProgress.target
        ? "Your first full week"
        : `${weekProgress.target - weekProgress.done} more for a full week`;
    }
    return "Not started yet";
  }
  return currentStreak >= longestStreak ? "Your best yet" : `${longestStreak - currentStreak} from your best`;
}

/** A target above one is an amount to fill in; anything else is simply done or not. */
export const isMeasured = (h: Pick<HabitRowData, "targetValue">) => (h.targetValue ?? 1) > 1;

/**
 * Tap to tick it off. A measured habit asks how much instead, so 8,000 of 10,000 steps shows as part done.
 * The dots hold the rest: today off, or the habit's own page.
 */
export function HabitRow({ data, onSave, onRest }: { data: HabitRowData; onSave?: (value: number) => void; onRest?: (rest: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const { targetValue: target, unit } = data, value = data.value ?? 0;
  const done = data.progress >= 1, measured = isMeasured(data);

  function toggleOpen() {
    setAmount(value ? String(value) : "");
    setOpen(!open);
  }
  function save(next: number) {
    if (!Number.isFinite(next) || next < 0 || next > 100_000) return;
    onSave?.(next);
    setOpen(false);
  }
  // Kept on the phone from before `week` existed, it has none until the next load.
  const week: DayState[] = [...(data.week ?? []), done ? "done" : value > 0 ? "part" : "off"];
  // One fact, so it is never cut off beside the week. Open the row for the rest.
  const line = data.resting ? "Resting today"
    : data.weekProgress ? `${data.weekProgress.done} of ${data.weekProgress.target} this week`
    : measured ? amountDone(value, target, unit)
    : !done && data.cue ? data.cue : streakLine(data);
  const more = [data.cue, streakLine(data)].filter((t) => t && t !== line).join(" · ");

  return (
    <li className={cn(open && "rounded-card bg-surface-2")}>
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => (measured ? toggleOpen() : save(done ? 0 : target))}
          {...(measured ? { "aria-expanded": open } : { "aria-pressed": done })}
          className="press flex min-h-14 min-w-0 flex-1 items-center gap-2.5 py-2 text-left"
        >
          <Disc progress={data.progress} done={done} resting={data.resting} />
          <span className="min-w-0 flex-1">
            <span className={cn("line-clamp-2 text-[0.9375rem] leading-tight font-medium break-words", (done || data.resting) && "text-text-muted")}>{data.name}</span>
            <span className="mt-0.5 block truncate text-[0.8125rem] text-text-muted">{line}</span>
          </span>
          <DayDots days={week} label={daysText(week)} />
          {data.currentStreak > 0 ? (
            <span className="flex min-w-10 shrink-0 items-baseline justify-end gap-0.5 text-spark" aria-label={`${data.currentStreak} ${data.streakUnit} streak`}>
              <span data-numeric className="font-display text-lg font-bold">{data.currentStreak}</span>
              <span className="text-xs">{data.streakUnit === "week" ? "wk" : "d"}</span>
            </span>
          ) : <span aria-hidden className="w-10 shrink-0" />}
        </button>
        <button type="button" onClick={toggleOpen} aria-expanded={open} aria-label={`More for ${data.name}`} className="-mr-3 grid size-11 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-surface-2">
          <MoreHorizontal className="size-4" aria-hidden />
        </button>
      </div>
      {open ? (
        <div className="space-y-2 px-2 pb-3">
          {more ? <p className="text-[0.8125rem] text-text-secondary">{more}</p> : null}
          {measured ? (
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (amount.trim()) save(Number(amount)); }}>
              <label className="min-w-0 flex-1 text-xs text-text-secondary">
                How much today{unit ? ` (${unit})` : ""}
                <input type="number" min={0} max={100000} step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(target)} className={INPUT_CLASS} />
              </label>
              <Button type="submit" variant="primary" size="sm" className="h-11">Save</Button>
              {done ? null : <Button type="button" size="sm" className="h-11" onClick={() => save(target)}>Did it all</Button>}
            </form>
          ) : null}
          <div className="flex flex-wrap gap-1">
            {measured && value > 0 ? <Button type="button" variant="ghost" size="sm" className="h-11" onClick={() => save(0)}>Clear</Button> : null}
            {done || !onRest ? null : <Button type="button" variant="ghost" size="sm" className="h-11" onClick={() => { onRest(!data.resting); setOpen(false); }}><Moon className="size-4" aria-hidden />{data.resting ? "Not resting after all" : "Rest today"}</Button>}
            <Link href={`/habits/${data.id}`} className="inline-flex min-h-11 items-center px-3 text-sm text-accent hover:underline">History and edit</Link>
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** Fills like a clock as you go, and is solid with a tick when it's done. */
function Disc({ progress, done, resting }: { progress: number; done: boolean; resting: boolean }) {
  const r = 6, around = 2 * Math.PI * r; // a line as thick as the circle is wide draws a slice
  return (
    <span className="relative grid size-8 shrink-0 place-items-center">
      <svg viewBox="0 0 28 28" fill="none" className={cn("size-7 -rotate-90", resting ? "stroke-border-strong" : "stroke-habits")} aria-hidden>
        <circle cx={14} cy={14} r={12.75} strokeWidth={2.5} />
        <circle cx={14} cy={14} r={r} strokeWidth={2 * r + 1} strokeDasharray={around} strokeDashoffset={around * (1 - Math.min(1, progress))} className="transition-[stroke-dashoffset] duration-300 ease-out" />
      </svg>
      {done ? <Check className="check-in absolute size-4 text-bg" strokeWidth={3.5} aria-hidden /> : resting ? <Moon className="absolute size-3.5 text-text-muted" aria-hidden /> : null}
    </span>
  );
}
