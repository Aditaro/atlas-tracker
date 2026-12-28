import Link from "next/link";
import { notFound } from "next/navigation";
import { AddReading, ArchiveSeries, CsvImport, DeleteReading, EditMeasure } from "@/components/metrics/metric-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { RemindMe } from "@/components/reminders/remind-me";
import { ActButton } from "@/components/ui/act-button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { listReminders } from "@/lib/queries/reminders";
import { getSeries } from "@/lib/queries/metrics";
import { getUserPreferences } from "@/lib/queries/settings";
import { userToday } from "@/lib/queries/today";
import { storageCutoff } from "@/lib/storage";

export const metadata = { title: "Measure" };

function Trend({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 26}`).join(" ");
  return <svg viewBox="0 0 100 30" className="h-20 w-full" role="img" aria-label={`Trend over the last ${values.length} readings, from ${values[0]} to ${values[values.length - 1]}`} preserveAspectRatio="none"><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" className="text-accent" /></svg>;
}

const summary = "flex min-h-11 cursor-pointer items-center text-sm font-medium";

export default async function SeriesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ all?: string | string[] }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const showAll = (await searchParams).all === "1";
  const today = userToday(user.timezone);
  const [data, reminders, preferences] = await Promise.all([
    getSeries(user.id, id, null),
    listReminders(user.id),
    getUserPreferences(user.id),
  ]);
  if (!data) notFound();
  const { series, points } = data;
  const cutoff = storageCutoff(today, preferences.storageDays);
  const inWindow = cutoff ? points.filter((point) => point.date >= cutoff) : points;
  const shown = showAll ? points : points.slice(0, Math.max(10, inWindow.length));
  return (
    <div>
      <ModuleHeader module="metrics" title={series.name} back={{ href: "/metrics", label: "Measures" }} actions={<><ArchiveSeries id={series.id} name={series.name} archived={series.archived} /><ActButton icon="delete" url={`/api/metrics/${series.id}`} method="DELETE" ask={`Delete “${series.name}”? Every reading goes too. Goals that followed it lose their link.`} goTo="/metrics" aria-label={`Delete ${series.name}`}>Delete this measure</ActButton></>} />
      {points.length > 1 ? <Card className="mt-4"><Trend values={[...points].reverse().map((p) => p.value)} /></Card> : null}
      <Card className="mt-4"><AddReading seriesId={series.id} today={today} /></Card>
      {series.archived ? null : <Card className="mt-4 py-2"><RemindMe kind="measure" targetId={series.id} name={series.name} reminders={reminders} /></Card>}
      <Card className="mt-4"><details><summary className={summary}>Import from a file</summary><div className="pt-3"><CsvImport seriesId={series.id} /></div></details></Card>
      {points.length > 0 ? (
        <Card className="mt-4 p-0">
          <ul className="divide-y divide-border">
            {shown.map((p) => (
              <li key={p.date} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
                <span className="text-text-secondary">{p.date}</span>
                <span><strong>{p.value}</strong> {series.unit ?? ""}</span>
                <DeleteReading seriesId={series.id} name={series.name} date={p.date} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {!showAll && shown.length < points.length ? <Link href={`/metrics/${series.id}?all=1`} className="mt-2 inline-flex min-h-11 items-center text-sm text-accent hover:underline">Show all {points.length} readings</Link> : null}
      {showAll ? <Link href={`/metrics/${series.id}`} className="mt-2 inline-flex min-h-11 items-center text-sm text-accent hover:underline">Show recent readings</Link> : null}
      <Card className="mt-4"><details><summary className={summary}>Edit</summary><div className="pt-3"><EditMeasure id={series.id} name={series.name} unit={series.unit} direction={series.direction} /></div></details></Card>
    </div>
  );
}
