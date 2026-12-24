"use client";

import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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

/** "18 Aug" from an ISO week-start date. */
function weekLabel(week: string): string {
  const [, month, day] = week.split("-").map(Number);
  const name = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ][month - 1];
  return `${day} ${name}`;
}

function VolumeTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: VolumeWeek }[];
}) {
  if (!active || !payload?.length) return null;
  const week = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 shadow-[var(--shadow)]">
      <p className="text-xs text-text-muted">Week of {weekLabel(week.week)}</p>
      {/* Values wear text tokens; the bar beside them carries the identity. */}
      <p data-numeric className="text-sm font-medium text-text">
        {formatKg(week.volumeKg)}
      </p>
      <p className="text-xs text-text-muted">
        {week.workouts} session{week.workouts === 1 ? "" : "s"}
      </p>
    </div>
  );
}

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
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 16, right: 4, bottom: 0, left: 4 }}
            // A 2px surface gap between adjacent bars, rather than a border
            // drawn around each one.
            barCategoryGap={2}
          >
            <XAxis
              dataKey="week"
              tickFormatter={weekLabel}
              // Every third week: twelve labels collide at 430px.
              interval={2}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--text-muted)", fontSize: 10 }}
              dy={4}
            />
            {/* Scale only — the tooltip and the peak label carry the numbers. */}
            <YAxis hide domain={[0, "dataMax"]} />
            <Tooltip
              content={<VolumeTooltip />}
              cursor={{ fill: "var(--surface-2)" }}
            />
            <Bar
              dataKey="volumeKg"
              // Rounded data-end, anchored square to the baseline.
              radius={[4, 4, 0, 0]}
              maxBarSize={14}
              isAnimationActive={false}
            >
              {data.map((week) => (
                <Cell
                  key={week.week}
                  fill="var(--f-body)"
                  // A week you did not train is absent, not a stub of colour.
                  fillOpacity={week.volumeKg > 0 ? 1 : 0}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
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
              <th scope="row">{weekLabel(week.week)}</th>
              <td>{formatKg(week.volumeKg)}</td>
              <td>{week.workouts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
