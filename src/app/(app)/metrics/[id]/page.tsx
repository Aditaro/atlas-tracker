import Link from "next/link";
import { notFound } from "next/navigation";
import { MeasureChart } from "@/components/metrics/measure-chart";
import { AddReading, ArchiveSeries, CsvImport, DeleteReading, EditMeasure } from "@/components/metrics/metric-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { RemindMe } from "@/components/reminders/remind-me";
import { ActButton } from "@/components/ui/act-button";
import { Card, CardHeader } from "@/components/ui/card";
import { DayMark, Row, Rows } from "@/components/ui/rows";
import { requireUser } from "@/lib/auth";
import { dayOfWeek, monthLabel } from "@/lib/dates";
import { byMonth, chartRuns, measured } from "@/lib/measure-chart";
import { isUuid } from "@/lib/ids";
import { listReminders } from "@/lib/queries/reminders";
import { getMeasureGoals, getSeries } from "@/lib/queries/metrics";
import { getUserPreferences } from "@/lib/queries/settings";
import { userToday } from "@/lib/queries/today";
import { storageCutoff } from "@/lib/storage";

export const metadata = { title: "Measure" };

/** Readings on screen before "Show all". Each has its own delete button, so years of them would be slow. */
const MOST = 60;

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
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
  const [data, reminders, preferences, goals] = await Promise.all([
    getSeries(user.id, id, null),
    listReminders(user.id),
    getUserPreferences(user.id),
    isUuid(id) ? getMeasureGoals(user.id, [id]) : null,
  ]);
  if (!data) notFound();
  const { series, points } = data;
  const cutoff = storageCutoff(today, preferences.storageDays);
  const inWindow = cutoff ? points.filter((point) => point.date >= cutoff) : points;
  const shown = showAll ? points : points.slice(0, Math.min(MOST, Math.max(10, inWindow.length)));
  return (
    <div className="panels space-y-4">
      <ModuleHeader module="metrics" title={series.name} back={{ href: "/metrics", label: "Measures" }} actions={<><ArchiveSeries id={series.id} name={series.name} archived={series.archived} /><ActButton icon="delete" url={`/api/metrics/${series.id}`} method="DELETE" ask={`Delete “${series.name}”? Every reading goes too. Goals that followed it lose their link.`} goTo="/metrics" aria-label={`Delete ${series.name}`}>Delete this measure</ActButton></>} />
      <div><Card className="cut-card"><MeasureChart name={series.name} unit={series.unit} runs={chartRuns([...points].reverse().map(({ date, value }) => ({ date, value })), today)} today={today} goal={goals?.get(id)} big /></Card></div>
      <section aria-label="Add a reading"><CardHeader title="Add a reading" /><AddReading seriesId={series.id} today={today} /></section>
      {byMonth(shown).map(([month, readings]) => (
        <section key={month} aria-label={monthLabel(`${month}-01`)}>
          <CardHeader title={monthLabel(`${month}-01`, { relativeTo: today })} />
          <Rows className="-my-2">
            {readings.map((p) => (
              <Row key={p.date} lead={<DayMark day={Number(p.date.slice(8))} weekday={WEEKDAY[dayOfWeek(p.date)]} />} title={measured(p.value, series.unit)} detail={p.note}>
                <DeleteReading seriesId={series.id} name={series.name} date={p.date} />
              </Row>
            ))}
          </Rows>
        </section>
      ))}
      {!showAll && shown.length < points.length ? <Link href={`/metrics/${series.id}?all=1`} className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">Show all {points.length} readings</Link> : null}
      {showAll ? <Link href={`/metrics/${series.id}`} className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">Show recent readings</Link> : null}
      <Card className="divide-y divide-border py-1">
        {series.archived ? null : <RemindMe kind="measure" targetId={series.id} name={series.name} reminders={reminders} />}
        <details><summary className={summary}>Import from a file</summary><div className="pt-1 pb-3"><CsvImport seriesId={series.id} /></div></details>
        <details><summary className={summary}>Edit</summary><div className="pt-1 pb-3"><EditMeasure id={series.id} name={series.name} unit={series.unit} direction={series.direction} /></div></details>
      </Card>
    </div>
  );
}
