import { Bars } from "@/components/ui/charts";
import { shortDate } from "@/lib/dates";
import { formatKg } from "@/lib/fitness/format";

export type VolumeWeek = { week: string; volumeKg: number; workouts: number };

/** Weekly training volume, twelve weeks, opening on the heaviest. */
export function VolumeChart({ data }: { data: VolumeWeek[] }) {
  return <Bars label="Weight lifted each week" color="var(--f-body)" points={data.map((w) => ({ label: `Week of ${shortDate(w.week)}`, value: w.volumeKg, shown: formatKg(w.volumeKg), note: `${w.workouts} workout${w.workouts === 1 ? "" : "s"}` }))} />;
}
