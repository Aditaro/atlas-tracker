"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { MeasureChart } from "@/components/metrics/measure-chart";
import { MeasureToday } from "@/components/metrics/measure-today";
import { shortDate } from "@/lib/dates";
import { changeIn, measured, runFor, type Runs } from "@/lib/measure-chart";
import type { MeasureGoal, SeriesSummary } from "@/lib/queries/metrics";

/** One measure: where it is and which way it's going, today's number box, and its chart when you tap it. */
export function MeasureRow({ measure: m, runs, goal, today }: { measure: SeriesSummary; runs: Runs; goal?: MeasureGoal; today: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const change = changeIn(runFor(runs, "month", today), "month", m.unit, today);

  return (
    <li className="py-1">
      <div className="flex items-center gap-2">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex min-h-16 min-w-0 flex-1 items-center gap-2 py-2 text-left">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.9375rem] font-medium">{m.name}</span>
            {m.latest ? <span data-numeric className="block font-display text-xl leading-7 font-bold">{measured(m.latest.value, m.unit)}</span> : null}
            <span className="block text-[0.8125rem] text-pretty text-text-muted first-letter:uppercase">{change ?? (m.latest ? `on ${shortDate(m.latest.date, { relativeTo: today })}` : "No readings yet")}</span>
          </span>
          <ChevronDown aria-hidden className={`size-4 shrink-0 text-text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>
        {m.archived ? null : <MeasureToday id={m.id} name={m.name} unit={m.unit} today={today} value={m.today} />}
      </div>
      <div id={id} hidden={!open}>
        {open ? (
          <div className="page-in pt-2 pb-3">
            <MeasureChart name={m.name} unit={m.unit} runs={runs} today={today} goal={goal} />
            <Link href={`/metrics/${m.id}`} className="press mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent">Open {m.name}<ChevronRight className="size-4" aria-hidden /></Link>
          </div>
        ) : null}
      </div>
    </li>
  );
}
