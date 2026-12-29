"use client";

import Link from "next/link";
import { useState } from "react";
import { Trend } from "@/components/ui/charts";
import { shortDate } from "@/lib/dates";
import { changeIn, measured, RANGES, runFor, type RangeKey, type Runs } from "@/lib/measure-chart";

/** A measure over time: what changed, in words, then the line itself, for as far back as you ask. */
export function MeasureChart({ name, unit, runs, today, goal, big }: { name: string; unit: string | null; runs: Runs; today: string; goal?: { id: string; title: string; target: number }; /** On its own page, where it is what the page is about. */ big?: boolean }) {
  // Three months shows a direction. With less than that written down, all of it.
  const [range, setRange] = useState<RangeKey>(() => (runFor(runs, "quarter", today).length > 1 ? "quarter" : "all"));
  const run = runFor(runs, range, today), last = runs.all.at(-1);
  if (!last) return <p className="py-3 text-sm text-text-secondary">No readings yet. Two of them make a line.</p>;
  const found = changeIn(run, range, unit, today) ?? (run.length ? "one reading so far" : `nothing since ${shortDate(last.date, { relativeTo: today })}`);

  return (
    <div>
      <h2 className={`mb-1 first-letter:uppercase ${big ? "text-2xl leading-8 font-bold" : "text-base font-semibold"}`}>{found}</h2>
      {run.length ? <Trend key={range} className={big ? "h-44" : undefined} color="var(--f-body)" label={`${name} over time`} target={goal?.target}
        points={run.map((p) => ({ label: shortDate(p.date, { relativeTo: today }), value: p.value, shown: measured(p.value, unit) }))} /> : null}
      {goal ? <p className="mt-1 text-[0.8125rem] text-text-secondary">The dashed line is {measured(goal.target, unit)}, from your goal <Link href={`/goals/${goal.id}`} className="tap underline underline-offset-4">{goal.title}</Link></p> : null}
      {runs.all.length > 2 ? (
        <div role="group" aria-label="How far back" className="segs mt-3">
          {RANGES.map((r) => <button key={r.key} type="button" aria-pressed={range === r.key} onClick={() => setRange(r.key)}>{r.label}</button>)}
        </div>
      ) : null}
    </div>
  );
}
