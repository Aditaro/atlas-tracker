"use client";

import { useState } from "react";
import { shortDate, weekdayTitle } from "@/lib/dates";
import type { DoneDay } from "@/lib/stats/done";

/** How strong each square is: nothing, then four steps from your quietest day to your busiest. */
const STRENGTH = ["var(--surface-3)", ...[25, 48, 74, 100].map((p) => `color-mix(in srgb, var(--accent) ${p}%, var(--surface-3))`)];
/** A week to a column, so sideways is a week and down is a day. */
const KEYS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

/** Fifteen weeks, a square a day. `days` starts on a Monday and ends today. Squares are too small for a finger each, so the whole grid is one control. */
export function DayGrid({ days }: { days: DoneDay[] }) {
  const [at, setAt] = useState(days.length - 1);
  const some = days.map((d) => d.n).filter(Boolean), low = Math.min(...some), high = Math.max(...some), day = days[at], weeks = Math.ceil(days.length / 7);
  const strength = (n: number) => (n === 0 ? 0 : high === low ? 3 : 1 + Math.round(((n - low) / (high - low)) * 3));
  const move = (to: number) => setAt(Math.min(days.length - 1, Math.max(0, to)));
  const when = `${weekdayTitle(day.date).slice(0, 3)} ${shortDate(day.date)}`;
  return (
    <figure className="m-0">
      <div className="flex gap-2">
        <div aria-hidden className="grid grid-rows-7 gap-[3px] text-xs leading-none text-text-muted">{["M", "", "W", "", "F", "", "S"].map((d, i) => <span key={i} className="grid place-items-center">{d}</span>)}</div>
        <div
          className="relative grid flex-1 grid-flow-col grid-rows-7 gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect(), slot = (x: number, size: number, of: number) => Math.min(of - 1, Math.max(0, Math.floor((x / size) * of)));
            move(slot(e.clientX - box.left, box.width, weeks) * 7 + slot(e.clientY - box.top, box.height, 7));
          }}
        >
          {days.map((d, i) => <span key={d.date} aria-hidden className={`aspect-square rounded-[3px] ${i === at ? "ring-2 ring-text" : ""}`} style={{ background: STRENGTH[strength(d.n)] }} />)}
          <input
            type="range" min={0} max={days.length - 1} step={1} value={at} onChange={(e) => move(Number(e.target.value))}
            onKeyDown={(e) => { if (KEYS[e.key]) { e.preventDefault(); move(at + KEYS[e.key]); } }}
            aria-label="What you did each day, the last 15 weeks" aria-valuetext={`${when}: ${day.what}`} className="scrub pointer-events-none absolute inset-0 size-full"
          />
        </div>
      </div>
      <figcaption className="mt-3 text-[0.9375rem]"><span className="font-semibold">{when}</span> <span className="text-text-secondary">{day.what}</span></figcaption>
    </figure>
  );
}
