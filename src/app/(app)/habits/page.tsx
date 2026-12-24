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
import { userToday } from "@/lib/queries/today";
import { habitVitality } from "@/lib/vitality";
import type { HabitSummary } from "@/lib/queries/habits";

export const metadata = { title: "Habits" };

export default async function HabitsPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const habits = await getHabits(user.id, today, {
    includeArchived: true,
    // Vitality is intentionally a past-seven-day context signal, not a
    // hidden four-month score. The wider habit history remains on detail pages.
    historyDays: 8,
  });

  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);
  const vitality = habitVitality(active.map((habit) => habit.recent), today);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader module="habits" title="Habits" />
        <Link
          href="/habits/new"
          className={buttonVariants({ variant: "primary", size: "sm" }) + " mt-3"}
        >
          <Plus className="size-4" />
          New
        </Link>
      </div>

      {active.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            message="No habits yet. Pick one thing you want to do more often — you can always change it later."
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
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-text-muted">
            Archived ({archived.length})
          </summary>
          <ul className="mt-3 space-y-3">
            {archived.map((habit) => (
              <HabitCard key={habit.id} habit={habit} />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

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
                  {habit.streakUnit === "week" ? "weeks" : "days"}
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
              : `${habit.breakStats.daysSinceLastSlip} days since last slip`}
            {" · "}Best {habit.longestStreak} days
            {habit.breakMode === "limit"
              ? ` · Today ${habit.breakStats?.todayCount ?? 0}/${habit.dailyCap}`
              : ""}
          </p>
        ) : (
          <Heatmap days={habit.recent} className="mt-3" />
        )}
      </Link>
    </li>
  );
}
