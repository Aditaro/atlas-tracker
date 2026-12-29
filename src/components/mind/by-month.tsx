import { DayMark, Rows } from "@/components/ui/rows";
import { monthLabel, parseDateString, weekdayTitle, type DateString } from "@/lib/dates";

/** Things with a day on them, newest first, under the month they fall in. */
export function ByMonth<T extends { date: DateString }>({ rows, today, children }: { rows: readonly T[]; today: DateString; children: (row: T) => React.ReactNode }) {
  const months = new Map<string, T[]>();
  for (const row of [...rows].sort((a, b) => b.date.localeCompare(a.date))) {
    const month = row.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), row]);
  }
  return [...months].map(([month, its]) => (
    <section key={month} className="mt-3 first:mt-0">
      <h3 className="text-[0.8125rem] font-medium text-text-muted">{monthLabel(`${month}-01`, { relativeTo: today })}</h3>
      <Rows>{its.map(children)}</Rows>
    </section>
  ));
}

export const DayOf = ({ date }: { date: DateString }) => <DayMark day={parseDateString(date).day} weekday={weekdayTitle(date).slice(0, 3)} />;
