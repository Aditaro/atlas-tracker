import Link from "next/link";
import { Plus } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { WeekLetters, WeekStrip } from "@/components/habits/heatmap";
import { VitalityCard } from "@/components/habits/vitality-card";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader, EmptyState } from "@/components/ui/card";
import { Rows } from "@/components/ui/rows";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { daysText, lastDays } from "@/lib/habits-shared";
import { getHabits } from "@/lib/queries/habits";
import { getStored } from "@/lib/queries/storage";
import { userToday } from "@/lib/queries/today";
import { habitVitality } from "@/lib/vitality";
import type { HabitSummary } from "@/lib/queries/habits";

export const metadata = { title: "Habits" };

export default async function HabitsPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [habits, archived] = await Promise.all([
    getHabits(user.id, today, {
      // Vitality is intentionally a past-seven-day context signal, not a
      // hidden four-month score. The wider habit history remains on detail pages.
      historyDays: 8,
    }),
    getStored(user.id, user.timezone, today, "habits"),
  ]);

  const active = habits.filter((h) => !h.archived);
  const vitality = habitVitality(active.map((habit) => habit.recent), today);

  return (
    <div>
      <ModuleHeader
        module="habits"
        title="Habits"
        actions={
          <Link href="/habits/new" className={buttonVariants({ variant: "primary", size: "sm" })}>
            <Plus className="size-4" aria-hidden />
            New
          </Link>
        }
      />

      {active.length === 0 ? (
          <EmptyState
            icon={MODULES.habits.icon}
            family="habits"
            message="No habits yet. Pick one thing you want to do more often. You can change it later."
            action={
              <Link
                href="/habits/new"
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                {MODULES.habits.emptyAction}
              </Link>
            }
          />
      ) : (
        <>
          <VitalityCard vitality={vitality} />
          <div className="panels mt-4">
            <section>
              <CardHeader title="The last seven days" />
              <WeekLetters today={today} />
              <Rows className="-mb-2">{active.map((habit) => <HabitLine key={habit.id} habit={habit} />)}</Rows>
            </section>
          </div>
        </>
      )}

      {archived.length > 0 ? (
        <Link href="/storage?kind=habits" className="mt-4 inline-flex min-h-11 items-center text-[0.8125rem] text-text-muted hover:text-text">
          {archived.length} archived in storage
        </Link>
      ) : null}
    </div>
  );
}

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

function HabitLine({ habit }: { habit: HabitSummary }) {
  const slip = habit.breakStats?.daysSinceLastSlip;
  return (
    <li>
      <Link href={`/habits/${habit.id}`} className="press block py-3">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-[0.9375rem] leading-tight font-medium break-words">{habit.name}</span>
            <span className="mt-0.5 block truncate text-[0.8125rem] text-text-muted">{habit.scheduleLabel}{habit.unit ? `, ${habit.targetValue} ${habit.unit}` : ""}</span>
          </span>
          {habit.currentStreak > 0 ? (
            <span className="flex shrink-0 items-baseline gap-1 text-spark">
              <span data-numeric className="font-display text-xl leading-none font-bold">{habit.currentStreak}</span>
              <span className="text-[0.8125rem]">{habit.streakUnit}{habit.currentStreak === 1 ? "" : "s"}</span>
            </span>
          ) : null}
        </span>
        <span className="mt-2 block">
          {habit.kind === "break" ? (
            <span className="block text-[0.8125rem] text-text-secondary">
              {slip == null ? "No slips yet" : `${days(slip)} since last slip`}, best {days(habit.longestStreak)}
              {habit.breakMode === "limit" ? <span className="block">Today {habit.breakStats?.todayCount ?? 0} of {habit.dailyCap}</span> : null}
            </span>
          ) : <WeekStrip days={habit.recent} label={daysText(lastDays(habit.recent, 7))} />}
        </span>
      </Link>
    </li>
  );
}
