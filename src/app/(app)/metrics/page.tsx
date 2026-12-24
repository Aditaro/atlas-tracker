import Link from "next/link";
import { NewSeriesForm } from "@/components/metrics/metric-forms";
import { MeasureToday } from "@/components/metrics/measure-today";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { diffDays } from "@/lib/dates";
import { listSeries } from "@/lib/queries/metrics";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Measures" };

function ago(date: string, today: string): string {
  const days = diffDays(today, date);
  return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

export default async function MetricsPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const series = await listSeries(user.id, today);
  return (
    <div>
      <ModuleHeader module="metrics" />
      <p className="mt-1 text-sm text-text-muted">Any number over time: weight, steps, sleep hours, problems solved. Goals can follow these.</p>
      <Card className="mt-4 p-0">
        {series.length > 0 ? (
          <ul className="divide-y divide-border">
            {series.map((s) => (
              <li key={s.id} className={`flex flex-wrap items-center justify-between gap-x-3 px-4 py-3 ${s.archived ? "opacity-50" : ""}`}>
                <div className="min-w-0">
                  <Link href={`/metrics/${s.id}`} className="flex min-h-8 items-center text-sm font-medium underline-offset-4 hover:underline">{s.name}{s.archived ? " (archived)" : ""}</Link>
                  <span className="block text-sm">
                    {s.latest ? <><strong>{s.latest.value}</strong> {s.unit ?? ""} <span className="text-xs text-text-muted">{ago(s.latest.date, today)}</span></> : <span className="text-text-muted">No readings yet</span>}
                  </span>
                </div>
                {s.archived ? null : <MeasureToday id={s.id} name={s.name} unit={s.unit} today={today} value={s.today} />}
              </li>
            ))}
          </ul>
        ) : <EmptyState message="Nothing tracked yet. Add your first measure below." />}
      </Card>
      <p className="mt-3 text-sm text-text-muted">Has a daily target, like 10,000 steps? <Link href="/habits/new?example=steps" className="underline underline-offset-4 hover:text-text">Make it a habit instead.</Link></p>
      <Card className="mt-4">
        <h2 className="mb-3 text-sm font-semibold text-text-secondary">Add a measure</h2>
        <NewSeriesForm existing={series.map((s) => s.name)} />
      </Card>
    </div>
  );
}
