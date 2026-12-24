"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Moon, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INPUT_CLASS } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { amountDone } from "@/lib/habits-shared";

export type HabitRowData = {
  id: string;
  name: string;
  /** 0..1. Binary habits are 0 or 1; measured ones fill proportionally. */
  progress: number;
  /** What today's value must reach to count. 1 for a plain check-off. */
  targetValue: number;
  currentStreak: number;
  longestStreak: number;
  /** "day" for daily habits, "week" for N-times-per-week ones. */
  streakUnit: "day" | "week";
  /** "steps", "pages". Null for a plain yes or no. */
  unit: string | null;
  /** Today's amount so far. */
  value: number;
  /** Let off today: not done, and not missed either. */
  resting: boolean;
  /**
   * For N-times-per-week habits: how the current week is going. A weekly
   * quota habit can be logged today and still have a zero streak — no week has
   * been completed yet — so the quota is the number worth showing.
   */
  weekProgress?: { done: number; target: number };
};

/**
 * Streaks are framed against your own best, never against an ideal — "3 from
 * your best" is the sentence that makes someone open the app tomorrow.
 * A broken streak is stated plainly and without red; nothing here scolds.
 */
function streakLine(data: HabitRowData) {
  const { currentStreak, longestStreak, streakUnit, weekProgress } = data;
  const unit = (n: number) =>
    streakUnit === "week" ? (n === 1 ? "week" : "weeks") : n === 1 ? "day" : "days";

  if (currentStreak === 0) {
    if (longestStreak > 0) {
      return `Best run ${longestStreak} ${unit(longestStreak)} — start another`;
    }
    // A weekly-quota habit can have plenty of history and still no completed
    // week. "Not started yet" would be a lie; the quota says more anyway.
    if (weekProgress) {
      return weekProgress.done >= weekProgress.target
        ? "Quota met — first full week"
        : `${weekProgress.target - weekProgress.done} more for a full week`;
    }
    return "Not started yet";
  }
  if (currentStreak >= longestStreak) {
    return `${currentStreak} ${unit(currentStreak)} — your best yet`;
  }
  const gap = longestStreak - currentStreak;
  return `${currentStreak} ${unit(currentStreak)} · ${gap} from your best`;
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
  const line = data.resting ? ["Resting today"] : [
    measured ? `${amountDone(value, target, unit)}${value > 0 && !done ? ` · ${Math.floor(data.progress * 100)}%` : ""}` : null,
    // Two parts at most: a third is cut off on a phone.
    data.weekProgress ? `${data.weekProgress.done} of ${data.weekProgress.target} this week` : value > 0 && measured && !done ? null : streakLine(data),
  ];

  return (
    <div className={cn("rounded-lg", open && "bg-surface-2")}>
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => (measured ? toggleOpen() : save(done ? 0 : target))}
          {...(measured ? { "aria-expanded": open } : { "aria-pressed": done })}
          className="press flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 text-left transition-colors hover:bg-surface-2"
        >
          <Ring progress={data.progress} done={done} resting={data.resting} />
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate text-sm font-medium", done ? "text-text-muted line-through" : data.resting ? "text-text-muted" : "text-text")}>{data.name}</span>
            <span className="block truncate text-xs text-text-muted">{line.filter(Boolean).join(" · ")}</span>
          </span>
          {data.currentStreak > 0 ? (
            <span className="flex shrink-0 items-baseline gap-1 text-spark" aria-label={`${data.currentStreak} ${data.streakUnit} streak`}>
              <span data-numeric className="font-display text-lg font-bold">{data.currentStreak}</span>
              <span className="text-xs">{data.streakUnit === "week" ? "wk" : "d"}</span>
            </span>
          ) : null}
        </button>
        <button type="button" onClick={toggleOpen} aria-expanded={open} aria-label={`More for ${data.name}`} className="grid size-11 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-surface-2">
          <MoreHorizontal className="size-4" aria-hidden />
        </button>
      </div>
      {open ? (
        <div className="space-y-2 px-2 pb-3">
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
    </div>
  );
}

/** 40px hit target minimum — this gets tapped one-handed, half asleep. */
function Ring({ progress, done, resting }: { progress: number; done: boolean; resting: boolean }) {
  const size = 28;
  const stroke = 2.5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;

  return (
    <span className="relative grid size-10 shrink-0 place-items-center">
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-3)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--f-habits)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(1, progress))}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      {done ? (
        <Check className="check-in absolute size-3.5 text-habits" strokeWidth={3} />
      ) : resting ? <Moon className="absolute size-3.5 text-text-muted" aria-hidden /> : null}
    </span>
  );
}
