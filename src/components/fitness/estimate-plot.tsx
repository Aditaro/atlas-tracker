"use client";

import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EstimatePointData } from "@/components/fitness/estimate-chart";
import { formatKg } from "@/lib/fitness/format";

function EstimateTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: EstimatePointData }[];
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 shadow-[var(--shadow)]">
      <p className="text-xs text-text-muted">{point.date}</p>
      <p data-numeric className="text-sm font-medium text-text">
        {formatKg(point.estimateKg)}
      </p>
      {/* Always say which set the estimate came from. */}
      <p data-numeric className="text-xs text-text-muted">
        from {formatKg(point.weightKg)} × {point.reps}
      </p>
    </div>
  );
}

export default function EstimatePlot({ data }: { data: EstimatePointData[] }) {
  const values = data.map((point) => point.estimateKg);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // Pad the domain so a flat-ish run doesn't render as a line pinned to the
  // frame, and so the top marker isn't clipped by the plot edge.
  const pad = Math.max(2.5, (high - low) * 0.2);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <XAxis
          dataKey="date"
          tickFormatter={(date: string) => date.slice(5).replace("-", "/")}
          // Ends only: interior dates collide at 430px and the tooltip
          // carries the rest. `preserveStartEnd` keeps BOTH — passing an
          // explicit `ticks` pair lets Recharts drop one for overlap, and
          // a lone right-hand tick reads as a broken axis.
          interval="preserveStartEnd"
          minTickGap={200}
          padding={{ left: 8, right: 8 }}
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--text-muted)", fontSize: 10 }}
          dy={4}
        />
        <YAxis hide domain={[low - pad, high + pad]} />
        <Tooltip
          content={<EstimateTooltip />}
          cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
        />
        <Line
          type="monotone"
          dataKey="estimateKg"
          stroke="var(--f-body)"
          strokeWidth={2}
          // A 2px surface ring keeps a marker legible where the line
          // doubles back over it.
          dot={{
            r: 3,
            fill: "var(--f-body)",
            stroke: "var(--surface)",
            strokeWidth: 2,
          }}
          activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2 }}
          isAnimationActive={false}
          connectNulls={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
