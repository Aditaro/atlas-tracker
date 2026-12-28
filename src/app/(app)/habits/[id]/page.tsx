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
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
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

      <p className="text-sm text-text-muted">
        {habit.scheduleLabel}
        {habit.unit ? ` · ${habit.targetValue} ${habit.unit} a day` : ""}
        {habit.archived ? " · archived" : ""}
      </p>
      {habit.description ? <p className="mt-1 text-sm text-pretty break-words text-text-secondary">{habit.description}</p> : null}

      <div className="mt-4 space-y-3">
        <div className="grid grid-cols-3 gap-3">
          {habit.kind === "break" ? (
            <>
              <Stat label="Clean streak" value={habit.currentStreak} unit="day" highlight />
              <Stat label="Since last slip" value={habit.breakStats?.daysSinceLastSlip ?? "None"} unit="day" />
              <Stat label="Best clean" value={habit.longestStreak} unit="day" />
            </>
          ) : (
            <>
              <Stat label="Current" value={habit.currentStreak} unit={habit.streakUnit} highlight />
              <Stat label="Best ever" value={habit.longestStreak} unit={habit.streakUnit} />
              <Stat label="Kept" value={Math.round(habit.completionRate * 100)} unit="%" />
            </>
          )}
        </div>

        {habit.breakMode === "limit" ? (
          <p className="text-sm text-text-secondary">
            Today: <span data-numeric>{habit.breakStats?.todayCount ?? 0} / {habit.dailyCap}</span> occurrences
          </p>
        ) : null}

        {habit.kind === "build" && shown.length ? (
          <Card>
            <h2 className="text-sm font-semibold text-text-secondary">{historyLabel(shown[0].date, today, shownDays)}</h2>
            <Heatmap days={shown} className="mt-3" />
            <HeatmapLegend days={shown} />
            {/* Only when there is more to see. */}
            {habit.recent.length <= usualDays ? null : showAll ? (
              <Link href={`/habits/${habit.id}`} className="mt-1 -mb-2 inline-flex min-h-11 items-center text-sm text-accent hover:underline">Show last {usualDays} days</Link>
            ) : (
              <Link href={`/habits/${habit.id}?all=1`} className="mt-1 -mb-2 inline-flex min-h-11 items-center text-sm text-accent hover:underline">Show the whole year</Link>
            )}
          </Card>
        ) : null}

        {!habit.archived && habit.kind === "build" ? <HabitProgressForm habitId={habit.id} today={today} initialValue={habit.todayValue} targetValue={habit.targetValue} unit={habit.unit} /> : null}
        {!habit.archived && habit.kind === "break" ? <SlipForm habitId={habit.id} today={today} /> : null}

        {!habit.archived && habit.kind === "build" ? <Card className="py-2"><RemindMe kind="habit" targetId={habit.id} name={habit.name} reminders={reminders} /></Card> : null}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  highlight,
}: {
  label: string;
  value: number | string;
  /** "%", or a word that takes an s. */
  unit: string;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-card border border-border bg-surface p-3">
      <p className="text-[11px] text-text-muted">
        {label}
      </p>
      <p
        className={`mt-1 font-display text-2xl leading-none font-bold ${
          highlight ? "text-habits" : "text-text"
        }`}
      >
        {value}
        {typeof value === "number" ? <span className="ml-1 text-xs font-normal text-text-muted">{unit}{unit === "%" || value === 1 ? "" : "s"}</span> : null}
      </p>
    </div>
  );
}
