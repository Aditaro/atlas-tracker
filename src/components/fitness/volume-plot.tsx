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
import type { VolumeWeek } from "@/components/fitness/volume-chart";
import { shortDate } from "@/lib/dates";
import { formatKg } from "@/lib/fitness/format";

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
      <p className="text-xs text-text-muted">Week of {shortDate(week.week)}</p>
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

export default function VolumePlot({ data }: { data: VolumeWeek[] }) {
  return (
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
          tickFormatter={(week: string) => shortDate(week)}
          // Every third week: twelve labels collide at 430px.
          interval={2}
          // Room for half of the first and last dates.
          padding={{ left: 8, right: 8 }}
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
  );
}
