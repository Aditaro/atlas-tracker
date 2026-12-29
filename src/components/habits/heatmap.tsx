"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { addDays, dayOfWeek, shortDate, type DateString } from "@/lib/dates";
import { WEEKDAY_LABELS } from "@/lib/habits-shared";
import type { DayCell } from "@/lib/streaks";

/**
 * A missed day is grey, never red. Breaking a streak is information, not a
 * telling-off — the whole tone of the app rests on that, and red here would
 * undo it.
 */
const LOOK: Partial<Record<DayCell["status"] | "part", { style: string; label: string }>> = {
  completed: { style: "bg-habits text-bg", label: "done" },
  part: { style: "bg-habits/35 text-text", label: "part done" },
  missed: { style: "bg-surface-3 text-text-secondary", label: "missed" },
  not_scheduled: { style: "border border-border-strong/50", label: "not due, or a day off" },
  pending: { style: "border border-dashed border-text-muted", label: "still open" },
};
const kind = (d: DayCell) => (d.status === "missed" && d.value > 0 ? "part" : d.status);

/** Five weeks. Up to here each day is big enough to read; more than that needs the small squares. */
const ROWS_UP_TO = 35;

/** The weekdays over a list of strips, once. */
export function WeekLetters({ today }: { today: DateString }) {
  return <p aria-hidden className="grid grid-cols-7 gap-1 text-center text-xs text-text-muted">{Array.from({ length: 7 }, (_, i) => <span key={i} className={i === 6 ? "font-semibold text-text" : undefined}>{WEEKDAY_LABELS[dayOfWeek(addDays(today, i - 6))]}</span>)}</p>;
}

/** The last seven days across the full width, for a list. Every row ends on today, so they line up. */
export function WeekStrip({ days, label }: { days: DayCell[]; label: string }) {
  const last = days.slice(-7);
  return (
    <span role="img" aria-label={label} className="grid grid-cols-7 gap-1">
      {Array.from({ length: 7 - last.length }, (_, i) => <span key={i} className="h-5" />)}
      {last.map((d) => <span key={d.date} className={cn("h-5 rounded-[3px]", LOOK[kind(d)]?.style)} />)}
    </span>
  );
}

/**
 * The days you kept it: a week to a row for a few weeks, oldest first, or a week to a column for longer.
 * Tap a day, or use the arrow keys, to read it. The slider under the grid is what the keys and a screen reader use.
 */
export function Heatmap({ days, unit, className }: { days: DayCell[]; unit: string | null; className?: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  if (days.length === 0) return null;
  const kept = days.filter((d) => d.status === "completed").length;
  const label = `Done on ${kept} of ${days.length} day${days.length === 1 ? "" : "s"}`;
  const first = dayOfWeek(days[0].date), today = days.at(-1)!.date, at = Math.min(picked ?? days.length - 1, days.length - 1);
  const read = (d: DayCell) => `${shortDate(d.date, { relativeTo: today })}: ${LOOK[kind(d)]?.label}${unit && d.value > 0 ? `, ${d.value} ${unit}` : ""}`;
  const cell = (d: DayCell, i: number, size: string, inside?: number) => <span key={d.date} data-day={i} className={cn(size, LOOK[kind(d)]?.style, i === picked && "ring-2 ring-text")}>{inside}</span>;

  return (
    <div className={className} onClick={(e) => { const day = (e.target as HTMLElement).dataset.day; if (day) setPicked(Number(day)); }}>
      <p className="mb-3 text-[0.8125rem] text-text-secondary">{picked === null ? "Tap a day to read it" : read(days[at])}</p>
      <div className="relative">
        {days.length > 1 ? <input type="range" min={0} max={days.length - 1} value={at} onChange={(e) => setPicked(Number(e.target.value))} aria-label="Read a day" aria-valuetext={read(days[at])} className="scrub pointer-events-none absolute inset-0 size-full" /> : null}
        {days.length <= ROWS_UP_TO ? (
          <div role="img" aria-label={label} className="grid grid-cols-7 gap-1 text-center text-xs text-text-muted">
            {/* The first row starts on the first day, so a new habit never opens with a gap. */}
            {WEEKDAY_LABELS.map((_, i) => <span key={i} className={addDays(days[0].date, i) === today ? "font-semibold text-text" : undefined}>{WEEKDAY_LABELS[(first + i) % 7]}</span>)}
            {days.map((d, i) => cell(d, i, "grid h-11 place-items-center rounded-[5px] tabular-nums", Number(d.date.slice(8))))}
            {/* The rest of a first week, still to come. */}
            {Array.from({ length: Math.max(0, 7 - days.length) }, (_, i) => <span key={i} className="h-11 rounded-[5px] border border-border" />)}
          </div>
        ) : (
          // Right to left only so that it opens scrolled to this week.
          <div role="img" aria-label={label} className="overflow-x-auto p-0.5 [direction:rtl]">
            <div className="mr-auto grid w-max [direction:ltr] grid-flow-col grid-rows-7 gap-[3px]">
              {/* Pad the first week so every row is one weekday, or the grid misleads. */}
              {Array.from({ length: first }, (_, i) => <span key={i} />)}
              {days.map((d, i) => cell(d, i, "size-[13px] rounded-[2px]"))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Explains only the colours that are on show. */
export function HeatmapLegend({ days }: { days: DayCell[] }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
      {Object.entries(LOOK).filter(([key]) => days.some((d) => kind(d) === key)).map(([key, { style, label }]) => (
        <span key={key} className="flex items-center gap-1.5"><span className={cn("size-[11px] rounded-[2px]", style)} />{label}</span>
      ))}
    </p>
  );
}
