import { CountUp } from "@/components/ui/count-up";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { HabitProgressForm } from "@/components/habits/habit-progress-form";
import { Heatmap, HeatmapLegend } from "@/components/habits/heatmap";
import { historyLabel } from "@/components/habits/history-label";
import { SlipForm } from "@/components/habits/slip-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { RemindMe } from "@/components/reminders/remind-me";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { habitFinding } from "@/lib/habit-finding";
import { getHabit } from "@/lib/queries/habits";
import { listReminders } from "@/lib/queries/reminders";
import { getUserPreferences } from "@/lib/queries/settings";
import { userToday } from "@/lib/queries/today";

export default async function HabitDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ all?: string | string[] }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const today = userToday(user.timezone);
  const showAll = (await searchParams).all === "1";
  const [habit, reminders, preferences] = await Promise.all([
    getHabit(user.id, id, today),
    listReminders(user.id),
    getUserPreferences(user.id),
  ]);

  if (!habit) notFound();

  const usualDays = preferences.storageDays === 0 ? 365 : Math.max(30, preferences.storageDays);
  const shownDays = showAll ? 365 : usualDays, shown = habit.recent.slice(-shownDays);
  // Read from every day there is, not only the ones on show.
  const finding = habit.recent.length ? habitFinding(habit.recent, { anyDay: habit.schedule.kind === "times_per_week", completed: habit.completedCount, scheduled: habit.scheduledCount }) : null;
  const slip = habit.breakStats?.daysSinceLastSlip;

  return (
    <div>
      <ModuleHeader
        module="habits"
        title={habit.name}
        back={{ href: "/habits", label: "Habits" }}
        actions={
          <>
            <Link href={`/habits/${habit.id}/edit`} aria-label={`Edit ${habit.name}`} title="Edit" className={buttonVariants({ variant: "ghost", size: "icon" })}>
              <Pencil className="size-[1.125rem]" aria-hidden />
            </Link>
            {habit.archived
              ? <ActButton icon="restore" url={`/api/habits/${habit.id}?restore=1`} method="DELETE" goTo="/habits" aria-label={`Restore ${habit.name}`}>Restore</ActButton>
              : <ActButton icon="archive" url={`/api/habits/${habit.id}`} method="DELETE" goTo="/habits" aria-label={`Archive ${habit.name}`}>Archive</ActButton>}
            <ActButton icon="delete" url={`/api/habits/${habit.id}?forever=1`} method="DELETE" ask={`Delete “${habit.name}” and every ${habit.kind === "break" ? "slip" : "day"} you logged?`} goTo="/habits" aria-label={`Delete ${habit.name}`}>Delete</ActButton>
          </>
        }
      />

      <p className="text-[0.8125rem] text-text-muted">
        {habit.scheduleLabel}
        {habit.unit ? `, ${habit.targetValue} ${habit.unit} a day` : ""}
        {habit.archived ? ", archived" : ""}
      </p>
      {habit.description ? <p className="mt-1 text-[0.9375rem] text-pretty break-words text-text-secondary">{habit.description}</p> : null}

      <div className="panels mt-4 space-y-4">
        {habit.kind === "break" ? (
          <section>
            <CardHeader title="Streak" />
            <Streak n={habit.currentStreak} unit="day" says="clean" />
            <p className="mt-3 text-[0.8125rem] text-text-secondary">{slip == null ? "No slips yet" : `${count(slip, "day")} since your last slip`}. Best run {count(habit.longestStreak, "day")}.</p>
            {habit.breakMode === "limit" ? <p className="mt-1 text-[0.8125rem] text-text-secondary">Today: <span data-numeric>{habit.breakStats?.todayCount ?? 0} of {habit.dailyCap}</span></p> : null}
          </section>
        ) : null}

        {finding ? (
          <div><Card className="cut-card bg-[light-dark(var(--surface),var(--surface-2))]">
            <p className="display text-2xl leading-tight font-bold">{finding.says}</p>
            <p className="mt-1.5 text-[0.8125rem] text-text-secondary">{finding.because}.</p>
            <h2 className="mt-5 text-base font-semibold">{historyLabel(shown[0].date, today, shownDays)}</h2>
            <Heatmap days={shown} unit={habit.unit} className="mt-0.5" />
            <HeatmapLegend days={shown} />
            {/* Only when there is more to see. */}
            {habit.recent.length <= usualDays ? null : (
              <Link href={showAll ? `/habits/${habit.id}` : `/habits/${habit.id}?all=1`} className="mt-1 -mb-2 inline-flex min-h-11 items-center text-sm text-accent hover:underline">{showAll ? `Show last ${usualDays} days` : "Show the whole year"}</Link>
            )}
          </Card></div>
        ) : null}

        {habit.kind === "build" ? (
          <section>
            <CardHeader title="Streak" />
            <Streak n={habit.currentStreak} unit={habit.streakUnit} says="in a row" />
            <p className="mt-2 text-[0.8125rem] text-text-secondary">Best ever {count(habit.longestStreak, habit.streakUnit)}. Kept {Math.round(habit.completionRate * 100)}% of the time.</p>
          </section>
        ) : null}

        {habit.archived ? null : habit.kind === "build" ? (
          <section>
            <CardHeader title="Today&apos;s amount" />
            <HabitProgressForm habitId={habit.id} today={today} initialValue={habit.todayValue} targetValue={habit.targetValue} unit={habit.unit} />
            <div className="mt-4 -mb-2 border-t border-border pt-1"><RemindMe kind="habit" targetId={habit.id} name={habit.name} reminders={reminders} /></div>
          </section>
        ) : (
          <section>
            <CardHeader title="I slipped" />
            <SlipForm habitId={habit.id} today={today} />
          </section>
        )}
      </div>
    </div>
  );
}

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

function Streak({ n, unit, says }: { n: number; unit: string; says: string }) {
  return (
    <p className="flex items-baseline gap-2">
      <span data-numeric className={`font-display text-4xl leading-none font-bold ${n ? "text-spark" : ""}`}><CountUp>{n}</CountUp></span>
      <span className="text-[0.9375rem] font-medium">{unit}{n === 1 ? "" : "s"} {says}</span>
    </p>
  );
}
