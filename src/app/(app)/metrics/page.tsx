import Link from "next/link";
import { NewSeriesForm } from "@/components/metrics/metric-forms";
import { MeasureRow } from "@/components/metrics/measure-row";
import { ModuleHeader } from "@/components/module-scaffold";
import { CardHeader, EmptyState } from "@/components/ui/card";
import { Rows } from "@/components/ui/rows";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { getMeasureGoals, getMeasureRuns, listSeries } from "@/lib/queries/metrics";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Measures" };

export default async function MetricsPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [series, runs] = await Promise.all([listSeries(user.id, today), getMeasureRuns(user.id, today)]);
  const goals = await getMeasureGoals(user.id, series.map((s) => s.id));
  const rows = (list: typeof series) => <Rows>{list.map((s) => <MeasureRow key={s.id} measure={s} runs={runs.get(s.id) ?? { all: [] }} goal={goals.get(s.id)} today={today} />)}</Rows>;
  const kept = series.filter((s) => !s.archived), archived = series.filter((s) => s.archived);
  return (
    <div className="panels space-y-4">
      <ModuleHeader module="metrics" />
      {kept.length ? <section aria-label="Your measures"><CardHeader title="Your measures" /><div className="-my-2">{rows(kept)}</div></section>
        : <EmptyState icon={MODULES.metrics.icon} family="body" message="Any number over time: weight, steps, sleep, problems solved. Pick one below to start, and a goal can follow it." />}
      {archived.length ? <section><details className="-my-2"><summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Archived</summary>{rows(archived)}</details></section> : null}
      <section aria-label="Add a measure">
        <CardHeader title="Add a measure" />
        <NewSeriesForm existing={series.map((s) => s.name)} />
        <p className="mt-4 text-sm text-text-muted">Has a daily target, like 10,000 steps? <Link href="/habits/new?example=steps" className="underline underline-offset-4 hover:text-text">Make it a habit instead.</Link></p>
      </section>
    </div>
  );
}
