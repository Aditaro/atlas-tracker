import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { Heatmap } from "@/components/habits/heatmap";
import { VitalityCard } from "@/components/habits/vitality-card";
import { buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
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
        <Card className="mt-4">
          <EmptyState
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
        </Card>
      ) : (
        <><VitalityCard vitality={vitality} /><ul className="mt-4 space-y-3">
          {active.map((habit) => (
            <HabitCard key={habit.id} habit={habit} />
          ))}
        </ul></>
      )}

      {archived.length > 0 ? (
        <Link href="/storage?kind=habits" className="mt-4 inline-flex min-h-11 items-center text-xs text-text-muted hover:text-text">
          {archived.length} archived in storage
        </Link>
      ) : null}
    </div>
  );
}

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

function HabitCard({ habit }: { habit: HabitSummary }) {
  return (
    <li>
      <Link
        href={`/habits/${habit.id}`}
        className="block rounded-card border border-border bg-surface p-4 transition-colors hover:bg-surface-2"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{habit.name}</p>
            <p className="mt-0.5 truncate text-xs text-text-muted">
              {habit.scheduleLabel}
              {habit.unit ? ` · ${habit.targetValue} ${habit.unit}` : ""}
              {habit.archived ? " · archived" : ""}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {habit.currentStreak > 0 ? (
              <span className="text-right">
                <span className="block font-display text-lg leading-none font-bold text-habits">
                  {habit.currentStreak}
                </span>
                <span className="block text-[10px] text-text-muted">
                  {habit.streakUnit}{habit.currentStreak === 1 ? "" : "s"}
                </span>
              </span>
            ) : null}
            <ChevronRight className="size-4 text-text-muted" aria-hidden />
          </div>
        </div>

        {habit.kind === "break" ? (
          <p className="mt-3 text-xs text-text-secondary">
            {habit.breakStats?.daysSinceLastSlip == null
              ? "No slips yet"
              : `${days(habit.breakStats.daysSinceLastSlip)} since last slip`}
            {" · "}Best {days(habit.longestStreak)}
            {habit.breakMode === "limit"
              ? ` · Today ${habit.breakStats?.todayCount ?? 0}/${habit.dailyCap}`
              : ""}
          </p>
        ) : (
          <Heatmap days={habit.recent.slice(-7)} className="mt-3" />
        )}
      </Link>
    </li>
  );
}
