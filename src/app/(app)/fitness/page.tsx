import Link from "next/link";
import { CalendarDays, ChevronRight, Download, PersonStanding, Plus, Search } from "lucide-react";
import { MusclesWorked } from "@/components/fitness/body-figures";
import { VolumeChart } from "@/components/fitness/volume-chart";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader, EmptyState } from "@/components/ui/card";
import { chip } from "@/components/ui/chip";
import { DayMark, Row, Rows } from "@/components/ui/rows";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { dayOfWeek, monthLabel, shortDate, startOfWeek } from "@/lib/dates";
import { formatKg, formatRecord, PR_LABEL } from "@/lib/fitness/format";
import { heaviestWeek, routineWords } from "@/lib/fitness/words";
import { byMonth } from "@/lib/measure-chart";
import { getMuscleSets, getRecentPRs, getRoutines, getWeeklyVolume, getWorkoutMuscles, getWorkouts, getWorkoutTags, type WorkoutSummary } from "@/lib/queries/fitness";
import { getRoutineTexts } from "@/lib/queries/workout-notes";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Fitness" };

/** Workouts shown before the rest fold away. */
const RECENT = 5;
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** The best to show at the end of the row, when an exercise has several. */
const TELLING = ["max_weight", "1rm", "max_reps", "best_pace", "max_volume"];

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
    getRecentPRs(user.id, 20),
    getMuscleSets(user.id, { since: startOfWeek(today, 1) }),
  ]);

  const muscles = await getWorkoutMuscles(user.id, history);
  const thisWeek = volume.at(-1)!.workouts, heaviest = heaviestWeek(volume);
  const months = (list: WorkoutSummary[]) => byMonth(list).map(([month, workouts]) => (
    <div key={month} className="mt-3 first:mt-0">
      <h3 className="font-sans text-[0.8125rem] text-text-muted">{monthLabel(`${month}-01`, { relativeTo: today })}</h3>
      <Rows>{workouts.map((w) => <WorkoutRow key={w.id} workout={w} muscles={muscles.get(w.id) ?? []} />)}</Rows>
    </div>
  ));
  // Newest first, so the first of each kind is the one that still stands.
  const bests = [...new Set(records.map((r) => r.exerciseId))].slice(0, 5).map((id) => records.filter((r) => r.exerciseId === id)
    .filter((r, i, all) => all.findIndex((x) => x.kind === r.kind) === i).sort((a, b) => TELLING.indexOf(a.kind) - TELLING.indexOf(b.kind)));

  return (
    <div className="panels space-y-4">
      <ModuleHeader module="fitness" title="Fitness" actions={<Link href="/fitness/new" className={buttonVariants({ variant: "primary", size: "sm" })}><Plus className="size-4" aria-hidden />Track workout</Link>} />
      <Link href="/fitness/body" className="cut-card press flex items-center gap-2 bg-surface py-4 pr-3 pl-4">
        <div className="min-w-0 flex-1"><MusclesWorked title="This week" found={thisWeek ? `${thisWeek} workout${thisWeek === 1 ? "" : "s"}` : undefined} load={week} empty="Nothing to colour in yet. Your next workout starts the picture." /></div>
        <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
      </Link>

      <section aria-label="Your routines">
        <CardHeader title="Your routines" action={<Link href="/fitness/routines/new" aria-label="Add a routine" className={buttonVariants({ variant: "ghost", size: "sm", className: "-mr-3" })}><Plus className="size-4" aria-hidden />Routine</Link>} />
        {routines.length ? (
          <Rows className="-my-2">
            {routines.map((r) => {
              const days = planned.find((p) => p.id === r.id)?.weekdays ?? [];
              return (
                <Row key={r.id} href={`/fitness/routines/${r.id}/edit`} detail={routineWords(r.text) || "Nothing in it yet"}
                  title={<><span className="sr-only">Edit </span>{r.name}{days.length ? <span className="ml-2 text-[0.8125rem] font-normal text-text-secondary">{days.map((d) => WEEKDAY_SHORT[d]).join(", ")}</span> : null}</>}>
                  <Link href={`/fitness/new?routine=${r.id}`} aria-label={`Do ${r.name}`} className={buttonVariants({ size: "sm", className: "shrink-0" })}>Do it</Link>
                </Row>
              );
            })}
          </Rows>
        ) : <p className="text-sm text-pretty text-text-secondary">Save the workouts you repeat, with their sets and reps. Then logging one is a tap.</p>}
      </section>

      {history.length === 0 && !tag ? (
        <EmptyState
          icon={MODULES.fitness.icon}
          family="body"
          message="Nothing logged yet. Write down your last workout, or import your history from Hevy."
          action={<Link href="/fitness/new" className={buttonVariants()}>{MODULES.fitness.emptyAction}</Link>}
        />
      ) : (
        <>
          <section aria-label="History">
            <CardHeader title="History" />
            {tags.length ? (
              <nav aria-label="Workout tags" className="mb-3 flex flex-wrap gap-2">
                {[undefined, ...tags].map((t) => <Link key={t ?? ""} href={t ? `/fitness?tag=${encodeURIComponent(t)}` : "/fitness"} aria-current={t === tag ? "page" : undefined} className={chip(t === tag)}>{t ? `#${t}` : "All"}</Link>)}
              </nav>
            ) : null}
            {months(history.slice(0, RECENT))}
            {history.length > RECENT ? <details className="-mb-2"><summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Earlier workouts</summary>{months(history.slice(RECENT))}</details> : null}
          </section>

          {heaviest ? (
            <section>
              <CardHeader title={heaviest} />
              <p className="mb-2 text-[0.8125rem] text-text-muted">Weight lifted, last 12 weeks</p>
              <VolumeChart data={volume} />
            </section>
          ) : null}

          {bests.length > 0 ? (
            <section aria-label="Recent bests">
              <CardHeader title="Recent bests" />
              <Rows className="-my-2">
                {bests.map(([top, next]) => (
                  <Row key={top.exerciseId} href={`/fitness/exercises/${top.exerciseId}`} title={top.exerciseName} end={formatRecord(top.kind, top.value)}
                    detail={<span className="block truncate first-letter:uppercase">{PR_LABEL[top.kind]}{next ? `, ${PR_LABEL[next.kind]} ${formatRecord(next.kind, next.value)}` : ""}</span>} />
                ))}
              </Rows>
            </section>
          ) : null}
        </>
      )}
      <nav aria-label="Fitness tools" className="grid grid-cols-2 gap-2">
        {([["/fitness/plan", CalendarDays, "Week plan"], ["/fitness/exercises", Search, "Exercises"], ["/fitness/body", PersonStanding, "Muscles"], ["/fitness/import", Download, "Import from Hevy"]] as const).map(([href, Icon, label]) => (
          <Link key={href} href={href} className={buttonVariants({ className: "justify-start px-3" })}><Icon className="size-4" aria-hidden />{label}</Link>
        ))}
      </nav>
    </div>
  );
}

function WorkoutRow({ workout: w, muscles }: { workout: WorkoutSummary; muscles: string[] }) {
  const detail = muscles.length ? [muscles[0], ...muscles.slice(1).map((m) => m.toLowerCase())].join(", ") : w.exerciseCount ? `${w.exerciseCount} exercise${w.exerciseCount === 1 ? "" : "s"}` : w.notes?.split("\n")[0];
  return (
    <Row
      href={`/fitness/${w.id}`}
      // Seen first, but heard after the name.
      lead={<span aria-hidden className="contents"><DayMark day={Number(w.date.slice(8))} weekday={WEEKDAY_SHORT[dayOfWeek(w.date)]} /></span>}
      title={<>{w.name}<span className="sr-only">, {shortDate(w.date)}</span></>}
      detail={detail}
      end={w.volumeKg > 0 ? formatKg(w.volumeKg) : null}
    />
  );
}
