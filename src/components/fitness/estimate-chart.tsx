import { Trend } from "@/components/ui/charts";
import { shortDate } from "@/lib/dates";
import { formatKg } from "@/lib/fitness/format";

export type EstimatePointData = { date: string; estimateKg: number; weightKg: number; reps: number };

/** Estimated one-rep max, a point for each workout that gave one. It always says which set it came from. */
export function EstimateChart({ data, className }: { data: EstimatePointData[]; className?: string }) {
  return <div className={className}><Trend label="Estimated one-rep max" color="var(--f-body)" points={data.map((p) => ({ label: shortDate(p.date), value: p.estimateKg, shown: formatKg(p.estimateKg), note: `from ${formatKg(p.weightKg)} × ${p.reps}` }))} /></div>;
}
