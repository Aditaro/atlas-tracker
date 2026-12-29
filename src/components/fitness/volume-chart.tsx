"use client";

import dynamic from "next/dynamic";
import { shortDate } from "@/lib/dates";
import { formatKg } from "@/lib/fitness/format";

/**
 * Weekly training volume — one bar per week, twelve weeks.
 *
 * One series, so ONE colour for every bar. Shading bars darker-where-bigger
 * would double-encode height as hue and spend the only free channel on
 * information the bar already carries.
 *
 * No legend: with a single series the card title names it. No number on every
 * bar either — the heaviest week is direct-labelled and the tooltip carries
 * the rest, which is what keeps twelve bars legible at 430px.
 *
 * `var(--f-body)` resolves per theme, so light and dark are the design
 * system's own chosen steps rather than an automatic flip. Both were checked
 * against their own surface before this shipped.
 */

export type VolumeWeek = { week: string; volumeKg: number; workouts: number };

/** The bars, and the chart library with them, fetched once the page is up. They measure the screen first, so they never were in the page itself. */
const VolumePlot = dynamic(() => import("@/components/fitness/volume-plot"), { ssr: false });

export function VolumeChart({ data }: { data: VolumeWeek[] }) {
  const peak = data.reduce(
    (max, week) => (week.volumeKg > max ? week.volumeKg : max),
    0,
  );

  return (
    <figure className="m-0">
      {/*
        Height covers the plot AND the x-axis band. Fixing it to the plot alone
        is what gives a card its own tiny nested scrollbar.
      */}
      <div className="h-40 w-full">
        <VolumePlot data={data} />
      </div>

      <figcaption className="mt-1 text-xs text-text-muted">
        Heaviest week{" "}
        <span data-numeric className="text-text-secondary">
          {formatKg(peak)}
        </span>
      </figcaption>

      {/* The same data as a table, for screen readers and for anyone who
          would rather read the numbers than the bars. */}
      <table className="sr-only">
        <caption>Training volume by week</caption>
        <thead>
          <tr>
            <th scope="col">Week of</th>
            <th scope="col">Volume</th>
            <th scope="col">Sessions</th>
          </tr>
        </thead>
        <tbody>
          {data.map((week) => (
            <tr key={week.week}>
              <th scope="row">{shortDate(week.week)}</th>
              <td>{formatKg(week.volumeKg)}</td>
              <td>{week.workouts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
