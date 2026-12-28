import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  Download,
  Dumbbell,
  PersonStanding,
  Plus,
  Search,
  Trophy,
} from "lucide-react";
import { MusclesWorked } from "@/components/fitness/body-figures";
import { ModuleHeader } from "@/components/module-scaffold";
import { VolumeChart } from "@/components/fitness/volume-chart";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { startOfWeek } from "@/lib/dates";
import {
  formatKg,
  formatRecord,
  formatWorkoutDate,
  PR_LABEL,
} from "@/lib/fitness/format";
import {
  getMuscleSets,
  getRecentPRs,
  getRoutines,
  getWeeklyVolume,
  getWorkoutMuscles,
  getWorkouts,
  getWorkoutTags,
  type WorkoutSummary,
} from "@/lib/queries/fitness";
import { getRoutineTexts } from "@/lib/queries/workout-notes";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Fitness" };

/** Workouts shown before the rest fold away. */
const RECENT = 5;
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function FitnessPage({ searchParams }: { searchParams: Promise<{ tag?: string | string[] }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);

  const { tag: raw } = await searchParams;
  const tag = typeof raw === "string" ? raw : undefined;
  // Independent reads — no reason to make them wait for each other.
  const [routines, planned, tags, history, volume, records, week] = await Promise.all([
    getRoutineTexts(user.id),
    getRoutines(user.id),
    getWorkoutTags(user.id),
    getWorkouts(user.id, { limit: 30, tag }),
    getWeeklyVolume(user.id, today, 12),
    getRecentPRs(user.id, 5),
    getMuscleSets(user.id, { since: startOfWeek(today, 1) }),
  ]);

  const muscles = await getWorkoutMuscles(user.id, history);
  const row = (workout: WorkoutSummary) => <WorkoutRow key={workout.id} workout={workout} muscles={muscles.get(workout.id) ?? []} today={today} />;

  return (
    <div>
      <ModuleHeader module="fitness" title="Fitness" actions={<Link href="/fitness/new" className={buttonVariants({ variant: "primary", size: "sm" })}><Plus className="size-4" aria-hidden />Track workout</Link>} />
      <Link href="/fitness/body" className="press mt-3 flex items-center gap-2 rounded-card border border-border bg-surface py-3 pr-3 pl-4 shadow-[var(--shadow)]">
        <div className="min-w-0 flex-1"><MusclesWorked title="This week" load={week} empty="Nothing to colour in yet. Your next workout starts the picture." /></div>
        <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
      </Link>
      <section aria-labelledby="routines" className="mt-6">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 id="routines" className="text-sm font-semibold text-text-secondary">Your routines</h2>
          <Link href="/fitness/routines/new" aria-label="Add a routine" className={buttonVariants({ variant: "surface", size: "sm" })}><Plus className="size-4" aria-hidden />Routine</Link>
        </div>
        {routines.length ? (
          <ul className="space-y-2">
            {routines.map((r) => {
              const days = planned.find((p) => p.id === r.id)?.weekdays ?? [];
              return (
                <li key={r.id} className="flex items-center gap-2 rounded-card bg-surface pr-3">
                  <Link href={`/fitness/routines/${r.id}/edit`} aria-label={`Edit ${r.name}`} className="press min-w-0 flex-1 py-3 pl-4">
                    <span className="block truncate text-sm font-medium">{r.name}{days.length ? <span className="ml-2 text-xs font-normal text-text-muted">{days.map((d) => WEEKDAY_SHORT[d]).join(", ")}</span> : null}</span>
                    <span className="mt-0.5 line-clamp-2 text-xs text-text-muted">{r.text.split("\n").filter(Boolean).join(" · ") || "Nothing in it yet"}</span>
                  </Link>
                  <Link href={`/fitness/new?routine=${r.id}`} aria-label={`Do ${r.name}`} className={buttonVariants({ size: "sm" })}>Do it</Link>
                </li>
              );
            })}
          </ul>
        ) : <Card><EmptyState message="Save the workouts you repeat, with their sets and reps. Then logging one is a tap." action={<Link href="/fitness/routines/new" className={buttonVariants({ size: "sm" })}>Add a routine</Link>} /></Card>}
      </section>

      {history.length === 0 && !tag ? (
        <Card className="mt-4">
          <EmptyState
            message="Nothing logged yet. Write down your last workout, or import your history from Hevy."
            action={
              <span className="flex flex-wrap justify-center gap-2">
                <Link href="/fitness/new" className={buttonVariants({ variant: "primary", size: "sm" })}>{MODULES.fitness.emptyAction}</Link>
                <Link href="/fitness/import" className={buttonVariants({ size: "sm" })}>Import from Hevy</Link>
              </span>
            }
          />
        </Card>
      ) : (
        <>
          <h2 className="mt-6 mb-2 text-sm font-semibold text-text-secondary">
            History
          </h2>
          {tags.length ? (
            <nav aria-label="Workout tags" className="mb-3 flex flex-wrap gap-2 text-sm">
              {[undefined, ...tags].map((t) => <Link key={t ?? ""} href={t ? `/fitness?tag=${encodeURIComponent(t)}` : "/fitness"} aria-current={t === tag ? "page" : undefined} className={`rounded-full border px-3 py-1.5 ${t === tag ? "border-accent text-text" : "border-border text-text-secondary"}`}>{t ? `#${t}` : "All"}</Link>)}
            </nav>
          ) : null}
          <ul className="space-y-2">
            {history.slice(0, RECENT).map(row)}
          </ul>
          {history.length > RECENT ? <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-muted">Earlier workouts</summary><ul className="space-y-2">{history.slice(RECENT).map(row)}</ul></details> : null}

          {volume.some((week) => week.volumeKg > 0) ? (
            <Card className="mt-4">
              <CardHeader
                title="Weight lifted, last 12 weeks"
                accent="body"
                icon={Dumbbell}
              />
              <VolumeChart data={volume} />
            </Card>
          ) : null}

          {records.length > 0 ? (
            <Card className="mt-3">
              <CardHeader title="Recent bests" accent="body" icon={Trophy} />
              <ul className="-mx-1">
                {records.map((record) => (
                  <li
                    key={record.id}
                    className="flex items-baseline gap-3 px-1 py-1.5"
                  >
                    <Link
                      href={`/fitness/exercises/${record.exerciseId}`}
                      className="min-w-0 flex-1 truncate text-sm hover:text-text"
                    >
                      {record.exerciseName}
                    </Link>
                    <span className="shrink-0 text-xs text-text-muted">
                      {PR_LABEL[record.kind]}
                    </span>
                    <span
                      data-numeric
                      className="shrink-0 text-sm font-medium text-body"
                    >
                      {formatRecord(record.kind, record.value)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

        </>
      )}
      <nav aria-label="Fitness tools" className="mt-6 flex flex-wrap gap-2">
        {([["/fitness/import", Download, "Import from Hevy"], ["/fitness/body", PersonStanding, "Muscles"], ["/fitness/plan", CalendarDays, "Week plan"], ["/fitness/exercises", Search, "Exercises"]] as const).map(([href, Icon, label]) => (
          <Link key={href} href={href} className={buttonVariants({ size: "sm", variant: "surface" })}><Icon className="size-4" />{label}</Link>
        ))}
      </nav>
    </div>
  );
}

function WorkoutRow({
  workout,
  muscles,
  today,
}: {
  workout: WorkoutSummary;
  muscles: string[];
  today: string;
}) {
  const detail = [
    formatWorkoutDate(workout.date, today),
    workout.exerciseCount ? `${workout.exerciseCount} exercise${workout.exerciseCount === 1 ? "" : "s"}` : workout.notes?.split("\n")[0],
    workout.durationMin ? `${workout.durationMin} min` : null,
    ...workout.tags.map((t) => `#${t}`),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li>
      <Link
        href={`/fitness/${workout.id}`}
        className="flex items-center gap-3 rounded-card border border-border bg-surface p-3 transition-colors hover:bg-surface-2"
      >
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-full"
          style={{ background: "var(--f-body)" }}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {workout.name}
          </span>
          <span className="block truncate text-xs text-text-muted">
            {detail}
          </span>
          {muscles.length ? <span className="block truncate text-xs text-text-secondary">{muscles.join(", ")}</span> : null}
        </span>
        {workout.volumeKg > 0 ? (
          <span data-numeric className="shrink-0 text-sm text-text-secondary">
            {formatKg(workout.volumeKg)}
          </span>
        ) : null}
        <ChevronRight className="size-4 shrink-0 text-text-muted" />
      </Link>
    </li>
  );
}
