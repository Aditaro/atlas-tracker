import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { HabitProgressForm } from "@/components/habits/habit-progress-form";
import { Heatmap, HeatmapLegend } from "@/components/habits/heatmap";
import { SlipForm } from "@/components/habits/slip-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { RemindMe } from "@/components/reminders/remind-me";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getHabit } from "@/lib/queries/habits";
import { listReminders } from "@/lib/queries/reminders";
import { userToday } from "@/lib/queries/today";

export default async function HabitDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [habit, reminders] = await Promise.all([getHabit(user.id, id, today), listReminders(user.id)]);

  if (!habit) notFound();

  const unitLabel = habit.streakUnit === "week" ? "weeks" : "days";

  return (
    <div>
      <ModuleHeader
        module="habits"
        title={habit.name}
        back={{ href: "/habits", label: "Habits" }}
      />

      <p className="mt-1 text-sm text-text-muted">
        {habit.scheduleLabel}
        {habit.unit ? ` · ${habit.targetValue} ${habit.unit} a day` : ""}
        {habit.archived ? " · archived" : ""}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-3">
        {habit.kind === "break" ? (
          <>
            <Stat
              label="Clean streak"
              value={habit.currentStreak}
              suffix="days"
              highlight
            />
            <Stat
              label="Since last slip"
              value={habit.breakStats?.daysSinceLastSlip ?? "—"}
              suffix={habit.breakStats?.daysSinceLastSlip == null ? "" : "days"}
            />
            <Stat label="Best clean" value={habit.longestStreak} suffix="days" />
          </>
        ) : (
          <>
            <Stat
              label="Current"
              value={habit.currentStreak}
              suffix={unitLabel}
              highlight
            />
            <Stat label="Best ever" value={habit.longestStreak} suffix={unitLabel} />
            <Stat
              label="Kept"
              value={Math.round(habit.completionRate * 100)}
              suffix="%"
            />
          </>
        )}
      </div>

      {habit.breakMode === "limit" ? (
        <p className="mt-3 text-sm text-text-secondary">
          Today: <span data-numeric>{habit.breakStats?.todayCount ?? 0} / {habit.dailyCap}</span> occurrences
        </p>
      ) : null}

      {habit.kind === "build" ? (
        <Card className="mt-3">
          <h2 className="text-sm font-semibold text-text-secondary">
            Last year
          </h2>
          <Heatmap days={habit.recent} className="mt-3" />
          <HeatmapLegend />
        </Card>
      ) : null}

      {!habit.archived && habit.kind === "build" ? <HabitProgressForm habitId={habit.id} today={today} initialValue={habit.todayValue} targetValue={habit.targetValue} unit={habit.unit} /> : null}
      {!habit.archived && habit.kind === "break" ? <SlipForm habitId={habit.id} today={today} /> : null}

      {!habit.archived && habit.kind === "build" ? <Card className="mt-3 py-2"><RemindMe kind="habit" targetId={habit.id} name={habit.name} reminders={reminders} /></Card> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href={`/habits/${habit.id}/edit`}
          className={buttonVariants({ size: "sm" })}
        >
          <Pencil className="size-4" />
          Edit
        </Link>
        <ActButton url={`/api/habits/${habit.id}${habit.archived ? "?restore=1" : ""}`} method="DELETE" goTo="/habits">{habit.archived ? "Restore" : "Archive"}</ActButton>
        <ActButton url={`/api/habits/${habit.id}?forever=1`} method="DELETE" ask="Delete it and every day you logged?" goTo="/habits" aria-label={`Delete ${habit.name}`}>Delete</ActButton>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  suffix,
  highlight,
}: {
  label: string;
  value: number | string;
  suffix: string;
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
        <span className="ml-1 text-xs font-normal text-text-muted">
          {suffix}
        </span>
      </p>
    </div>
  );
}
