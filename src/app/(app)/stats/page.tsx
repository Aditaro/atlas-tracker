import Link from "next/link";
import { BarChart3, CheckSquare, Dumbbell, Repeat, Wallet } from "lucide-react";
import { VolumeChart } from "@/components/fitness/volume-chart";
import { Money } from "@/components/finance/money-figure";
import { Pending } from "@/components/module-scaffold";
import { StatRow } from "@/components/stats/stat-row";
import { Card, CardHeader } from "@/components/ui/card";
import { SectionBoundary, SectionUnavailable } from "@/components/ui/section-boundary";
import { requireUser } from "@/lib/auth";
import { settle } from "@/lib/settle";
import { getHabits } from "@/lib/queries/habits";
import { getWeeklyVolume } from "@/lib/queries/fitness";
import { getNutritionAverages } from "@/lib/queries/nutrition";
import { getActiveDayCount, getFinanceTrend, getTaskCompletion } from "@/lib/queries/stats";
import { getSpineDays, userToday } from "@/lib/queries/today";
import { previousStatsPeriod, resolveStatsPeriod, resolveStatsWindow, STATS_WINDOW_OPTIONS } from "@/lib/stats/period";
import { ratio } from "@/lib/stats/shared";
import { aggregateHabitCompletion, longestActiveStreak } from "@/lib/stats/habits";
import { compareToAverage } from "@/lib/stats/trend";
import { areaCoverage } from "@/lib/stats/coverage";

export const metadata = { title: "Stats" };

const EXAMPLE = [
  { title: "Days logged", detail: "Last 30 days", value: "27 / 30" },
  { title: "Habit rate", detail: "Across all habits", value: "78%" },
  { title: "Spend vs 3-month average", detail: "This month", value: "−6%" },
];

const FITNESS_WEEKS = 14;

/**
 * "+12%" / "−12%", never a bare number, since the sign is the point.
 *
 * The sign is picked from the ROUNDED value, not the raw ratio — a −0.3%
 * swing must read as "0%", not "−0%".
 */
function changeLabel(changeRatio: number): string {
  const pct = Math.round(Math.abs(changeRatio) * 100);
  if (pct === 0) return "0%";
  return `${changeRatio > 0 ? "+" : "−"}${pct}%`;
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const days = resolveStatsWindow((await searchParams).days);
  const period = resolveStatsPeriod(today, days);
  const previousPeriod = previousStatsPeriod(period);
  const currency = user.currency;

  const [activeDays, habits, previousHabits, weeks, food, tasks, previousTasks, financeTrend, spine] = await Promise.all([
    settle("stats-active-days", getActiveDayCount(user.id, period.from, period.to)),
    settle("stats-habits", getHabits(user.id, today, { historyDays: period.days })),
    settle("stats-previous-habits", getHabits(user.id, previousPeriod.to, { historyDays: previousPeriod.days })),
    settle("stats-fitness", getWeeklyVolume(user.id, today, FITNESS_WEEKS)),
    settle("stats-food", getNutritionAverages(user.id, today, period.days)),
    settle("stats-tasks", getTaskCompletion(user.id, period.from, period.to)),
    settle("stats-previous-tasks", getTaskCompletion(user.id, previousPeriod.from, previousPeriod.to)),
    settle("stats-money", getFinanceTrend(user.id, today)),
    settle("stats-areas", getSpineDays(user.id, today, period.days)),
  ]);

  const habitStats = habits ? aggregateHabitCompletion(habits) : null;
  const previousHabitStats = previousHabits ? aggregateHabitCompletion(previousHabits) : null;
  const longestStreak = habits ? longestActiveStreak(habits) : 0;
  const workoutsInWindow = weeks?.reduce((sum, w) => sum + w.workouts, 0) ?? 0;
  const habitCandidates = habits?.filter((habit) => habit.scheduledCount > 0) ?? [];
  const strongestHabit = [...habitCandidates].sort((a, b) => b.completionRate - a.completionRate || b.scheduledCount - a.scheduledCount)[0];
  const attentionHabit = [...habitCandidates].filter((habit) => habit.scheduledCount >= 3).sort((a, b) => a.completionRate - b.completionRate || b.scheduledCount - a.scheduledCount)[0];
  const coverage = spine ? areaCoverage(spine) : [];

  // .at(-1) / .slice(0, -1) rather than a fixed index: "current" is always
  // the last entry regardless of how many months getFinanceTrend fetches, so
  // the two files can't quietly drift out of sync on a magic number.
  const currentMonthSpend = Math.abs(financeTrend?.monthlySpend.at(-1)?.spendMinor ?? 0);
  const priorMonthsSpend = (financeTrend?.monthlySpend ?? [])
    .slice(0, -1)
    // A month before the account had any transactions isn't a real
    // zero-spend data point — averaging it in would understate the average
    // and overstate how much this month has changed.
    .filter((m) => m.hasHistory)
    .map((m) => Math.abs(m.spendMinor));
  const spendVsAverage = compareToAverage(currentMonthSpend, priorMonthsSpend);

  const netWorthNow = financeTrend?.netWorthByMonth.at(-1)?.netWorthMinor ?? 0;
  const netWorthThen = financeTrend?.netWorthByMonth[0]?.netWorthMinor;
  const netWorthVsThen =
    netWorthThen === undefined ? null : compareToAverage(netWorthNow, [netWorthThen]);

  const hasAnyData =
    (activeDays ?? 0) > 0 ||
    // An archived account with nothing on it isn't "data" — matches how
    // /finance itself decides whether you have accounts (finance/page.tsx
    // filters archived out before checking `.length === 0`).
    (financeTrend?.accounts.some((a) => !a.archived) ?? false) ||
    (habits?.length ?? 0) > 0 ||
    workoutsInWindow > 0 ||
    (food?.daysLogged ?? 0) > 0 ||
    (tasks?.total ?? 0) > 0;
  const showEmptyState =
    activeDays !== null && habits !== null && weeks !== null && food !== null &&
    tasks !== null && financeTrend !== null && spine !== null && !hasAnyData;

  return (
    <div>
      <header className="flex items-center gap-2 pt-2 pb-1">
        <BarChart3 className="size-5 shrink-0 text-text-secondary" aria-hidden />
        <h1 className="font-display text-3xl font-bold">Stats</h1>
      </header>

      {showEmptyState ? (
        <Pending
          what="The whole year as one spine, habit heatmaps, spending trends and training volume — everything you track, over time."
          rows={EXAMPLE}
        />
      ) : (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2" aria-label="Review period">
            {STATS_WINDOW_OPTIONS.map((option) => <Link key={option} href={`/stats?days=${option}`} aria-current={option === period.days ? "page" : undefined} className={`rounded-lg border px-3 py-2 text-sm ${option === period.days ? "border-accent bg-accent/10 text-text" : "border-border bg-surface text-text-secondary hover:bg-surface-2"}`}>Last {option} days</Link>)}
          </div>

          {activeDays !== null ? (
            <SectionBoundary name="Tracking coverage">
              <Card>
                <p className="text-sm text-text-secondary">Tracking coverage</p>
                <p className="font-display text-4xl font-bold">
                  <span data-numeric>
                    {activeDays} / {period.days}
                  </span>
                </p>
                <p className="mt-1 text-sm text-text-secondary">
                  days with a recorded Atlas event in this {period.days}-day review
                </p>
              </Card>
            </SectionBoundary>
          ) : <SectionUnavailable name="Tracking coverage" />}

          {spine ? (
            <SectionBoundary name="Your areas">
              <Card>
                <CardHeader title="Your areas" />
                <p className="mb-3 text-sm text-text-secondary">
                  Where Atlas has a dated record in the last {period.days} days.
                </p>
                <ul className="grid grid-cols-2 gap-x-4 divide-y divide-border sm:grid-cols-3">
                  {coverage.map((area) => (
                    <li key={area.family} className="flex items-baseline justify-between gap-2 py-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2"><span className="size-2 shrink-0 rounded-full" style={{ background: `var(--f-${area.family})` }} aria-hidden />{area.label}</span>
                      <span data-numeric className="shrink-0 text-xs text-text-muted">{area.daysTracked}d</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </SectionBoundary>
          ) : <SectionUnavailable name="Your areas" />}

          {weeks || food ? (
            <SectionBoundary name="Body">
              <Card>
                <CardHeader title="Body" accent="body" icon={Dumbbell} />
                <ul>
                  {weeks ? (
                    <StatRow
                      title="Workouts logged"
                      detail={`Last ${FITNESS_WEEKS} weeks`}
                      value={String(workoutsInWindow)}
                    />
                  ) : null}
                  {food ? <>
                  <StatRow
                    title="Food logged"
                    detail={`Last ${period.days} days`}
                    value={`${food.daysLogged} / ${period.days}`}
                  />
                  <StatRow title="Average energy" detail="On food-logged days" value={food.averages.kcal ? `${Math.round(food.averages.kcal)} kcal` : "—"} />
                  <StatRow title="Average protein" detail="On food-logged days" value={food.averages.proteinG ? `${Math.round(food.averages.proteinG)} g` : "—"} />
                  </> : null}
                </ul>
                {!weeks ? <SectionUnavailable name="Workouts" /> : !food ? <SectionUnavailable name="Food" /> : null}
                {weeks && workoutsInWindow > 0 ? (
                  <div className="mt-3">
                    <VolumeChart data={weeks} />
                  </div>
                ) : null}
              </Card>
            </SectionBoundary>
          ) : <SectionUnavailable name="Body" />}

          {financeTrend ? (
            <SectionBoundary name="Money">
              <Card>
                <CardHeader title="Money" accent="money" icon={Wallet} />
                <ul>
                  <StatRow
                    title="Spend vs 3-month average"
                    detail="This month, same point"
                    value={
                      spendVsAverage
                        ? changeLabel(spendVsAverage.changeRatio)
                        : "Not enough history"
                    }
                  />
                  <StatRow
                    title="Net worth"
                    detail={
                      netWorthVsThen
                        ? `${changeLabel(netWorthVsThen.changeRatio)} vs 6 months ago`
                        : undefined
                    }
                    value={<Money minor={netWorthNow} currency={currency} tone="plain" />}
                  />
                </ul>
              </Card>
            </SectionBoundary>
          ) : <SectionUnavailable name="Money" />}

          {habits && habitStats ? (
            <SectionBoundary name="Habits">
              <Card>
                <CardHeader title="Habits" accent="habits" icon={Repeat} />
                <ul>
                  <StatRow
                    title="Completion rate"
                    detail={`${habitStats.completedCount} of ${habitStats.scheduledCount} scheduled${previousHabitStats ? ` · ${rateChange(habitStats.rate, previousHabitStats.rate)}` : ""}`}
                    value={`${Math.round(habitStats.rate * 100)}%`}
                  />
                  <StatRow
                    title="Longest streak running"
                    value={longestStreak > 0 ? String(longestStreak) : "—"}
                  />
                  {strongestHabit ? <StatRow title="Strongest habit" detail={`${strongestHabit.completedCount}/${strongestHabit.scheduledCount} scheduled`} value={`${strongestHabit.name} · ${Math.round(strongestHabit.completionRate * 100)}%`} /> : null}
                  {attentionHabit && attentionHabit.id !== strongestHabit?.id ? <StatRow title="Worth reviewing" detail={`${attentionHabit.completedCount}/${attentionHabit.scheduledCount} scheduled — a signal, not a failure`} value={`${attentionHabit.name} · ${Math.round(attentionHabit.completionRate * 100)}%`} /> : null}
                </ul>
              </Card>
            </SectionBoundary>
          ) : <SectionUnavailable name="Habits" />}

          {tasks ? (
            <SectionBoundary name="Tasks">
              <Card>
                <CardHeader title="Tasks" accent="tasks" icon={CheckSquare} />
                <ul>
                  <StatRow
                    title="Completion rate"
                    detail={`${tasks.done} completed of ${tasks.total} scheduled${previousTasks ? ` · ${rateChange(ratio(tasks.done, tasks.total), ratio(previousTasks.done, previousTasks.total))}` : ""}`}
                    value={`${Math.round(ratio(tasks.done, tasks.total) * 100)}%`}
                  />
                </ul>
              </Card>
            </SectionBoundary>
          ) : <SectionUnavailable name="Tasks" />}
        </div>
      )}
    </div>
  );
}

function rateChange(current: number, previous: number): string {
  const points = Math.round((current - previous) * 100);
  if (points === 0) return "unchanged from previous period";
  return `${points > 0 ? "+" : "−"}${Math.abs(points)} percentage points vs previous period`;
}
