"use client";

import dynamic from "next/dynamic";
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

/** The line, and the chart library with it, fetched once the page is up. It measures the screen first, so it never was in the page itself. */
const EstimatePlot = dynamic(() => import("@/components/fitness/estimate-plot"), { ssr: false });

export function EstimateChart({
  data,
  className,
}: {
  data: EstimatePointData[];
  className?: string;
}) {
  return (
    <figure className={`m-0 ${className ?? ""}`}>
      <div className="h-36 w-full">
        <EstimatePlot data={data} />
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
