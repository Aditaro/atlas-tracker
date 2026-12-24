"use client";

import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatKg } from "@/lib/fitness/format";

/**
 * Estimated 1RM over time — one point per session that produced an estimate.
 *
 * A line, because the question is change over time on a continuous quantity.
 * One series, one hue, no legend: the card title names it.
 *
 * The curve is deliberately gappy where it is gappy. A session logged above
 * the rep cap, or without load, produces no estimate and therefore no point —
 * interpolating across it would draw strength that was never measured.
 */

export type EstimatePointData = {
  date: string;
  estimateKg: number;
  weightKg: number;
  reps: number;
};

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

export function EstimateChart({
  data,
  className,
}: {
  data: EstimatePointData[];
  className?: string;
}) {
  const values = data.map((point) => point.estimateKg);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // Pad the domain so a flat-ish run doesn't render as a line pinned to the
  // frame, and so the top marker isn't clipped by the plot edge.
  const pad = Math.max(2.5, (high - low) * 0.2);

  return (
    <figure className={`m-0 ${className ?? ""}`}>
      <div className="h-36 w-full">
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
      </div>

      <table className="sr-only">
        <caption>Estimated one-rep max by session</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Estimate</th>
            <th scope="col">From</th>
          </tr>
        </thead>
        <tbody>
          {/* Indexed, not keyed by date: one exercise can appear in two
              workouts on the same day, and each emits its own point. */}
          {data.map((point, index) => (
            <tr key={`${point.date}-${index}`}>
              <th scope="row">{point.date}</th>
              <td>{formatKg(point.estimateKg)}</td>
              <td>
                {formatKg(point.weightKg)} × {point.reps}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
