import Link from "next/link";
import { BarChart3, CheckSquare, Dumbbell, Repeat, Wallet } from "lucide-react";
import { lens } from "@/config/modules";
import { VolumeChart } from "@/components/fitness/volume-chart";
import { ModuleHeader } from "@/components/module-scaffold";
import { DayGrid } from "@/components/stats/day-grid";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Bars, Trend } from "@/components/ui/charts";
import { Row, Rows } from "@/components/ui/rows";
import { SectionBoundary, SectionUnavailable } from "@/components/ui/section-boundary";
import { requireUser } from "@/lib/auth";
import { addDays, addMonths, eachDay, monthLabel, shortDate, startOfWeek } from "@/lib/dates";
import { decimalsForCurrency, formatMoney } from "@/lib/money";
import { settle } from "@/lib/settle";
import { getHabits } from "@/lib/queries/habits";
import { getWeeklyVolume } from "@/lib/queries/fitness";
import { getNutritionAverages } from "@/lib/queries/nutrition";
import { getMood } from "@/lib/queries/overview";
import { getActiveDayCount, getDoneDays, getFinanceTrend, getTaskCompletion } from "@/lib/queries/stats";
import { getSpineDays, userToday } from "@/lib/queries/today";
import { areaCoverage } from "@/lib/stats/coverage";
import { doneDays } from "@/lib/stats/done";
import { findSomething, habitDays, habitWeeks } from "@/lib/stats/finding";
import { aggregateHabitCompletion, longestActiveStreak } from "@/lib/stats/habits";
import { previousStatsPeriod, resolveStatsPeriod, resolveStatsWindow, STATS_WINDOW_OPTIONS } from "@/lib/stats/period";
import { ratio } from "@/lib/stats/shared";
import { compareToAverage } from "@/lib/stats/trend";

export const metadata = { title: "Stats" };

const FITNESS_WEEKS = 14, GRID_WEEKS = 15;

const percent = (rate: number) => `${Math.round(rate * 100)}%`;
/** "4 points more than the 30 days before", from two rates. Points are taken from the rounded difference, so nothing reads as "0 points less". */
function rateChange(now: number, before: number, days: number): string {
  const points = Math.round((now - before) * 100);
  return points === 0 ? `the same as the ${days} days before` : `${Math.abs(points)} point${Math.abs(points) === 1 ? "" : "s"} ${points > 0 ? "more" : "less"} than the ${days} days before`;
}

/** What the section found, before its chart. */
const Says = ({ children }: { children: React.ReactNode }) => <p className="mb-4 text-[0.9375rem] text-pretty text-text-secondary">{children}</p>;

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const days = resolveStatsWindow((await searchParams).days);
  const period = resolveStatsPeriod(today, days);
  const previousPeriod = previousStatsPeriod(period);
  const currency = user.currency;

  const gridFrom = addDays(startOfWeek(today), -(GRID_WEEKS - 1) * 7), gridDays = eachDay(gridFrom, today);

  const [doneRows, longHabits, mood, activeDays, habits, previousHabits, weeks, food, tasks, previousTasks, financeTrend, spine] = await Promise.all([
    settle("stats-grid", getDoneDays(user.id, gridFrom, today, user.timezone)),
    settle("stats-habit-weeks", getHabits(user.id, today, { historyDays: gridDays.length })),
    settle("stats-mood", getMood(user.id, gridFrom, today)),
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

  // Day by day, because a "4 times a week" habit is counted over its whole life, not over this period.
  const kept = (list: typeof habits, until: string) => (list ? aggregateHabitCompletion(habitDays(list, until).map((d) => ({ scheduledCount: d.due, completedCount: d.done }))) : null);
  const habitStats = kept(habits, today), previousHabitStats = kept(previousHabits, period.from);
  const longestStreak = habits ? longestActiveStreak(habits) : 0;
  const workoutsInWindow = weeks?.reduce((sum, w) => sum + w.workouts, 0) ?? 0;
  const habitCandidates = habits?.filter((habit) => habit.streakUnit === "day" && habit.scheduledCount > 0) ?? [];
  const strongestHabit = [...habitCandidates].sort((a, b) => b.completionRate - a.completionRate || b.scheduledCount - a.scheduledCount)[0];
  const attentionHabit = [...habitCandidates].filter((habit) => habit.scheduledCount >= 3).sort((a, b) => a.completionRate - b.completionRate || b.scheduledCount - a.scheduledCount)[0];
  const coverage = spine ? areaCoverage(spine).sort((a, b) => b.daysTracked - a.daysTracked) : [];
  const running = longestStreak ? habits?.find((h) => h.currentStreak === longestStreak) : undefined;

  const days15 = longHabits ? habitDays(longHabits, today) : [];
  const finding = doneRows ? findSomething({ habits: days15, mood: mood?.mood ?? new Map(), workouts: new Set(doneRows.filter((r) => r.kind === "workout").map((r) => r.date)), today }) : null;
  // This week isn't over, and one Monday would read as a collapse.
  const habitTrend = habitWeeks(days15).filter((w) => w.week < startOfWeek(today));
  const taskWeeks = doneRows ? Array.from({ length: GRID_WEEKS }, (_, i) => addDays(gridFrom, i * 7)).map((week) => ({ week, n: doneRows.filter((r) => r.kind === "task" && startOfWeek(r.date) === week).reduce((sum, r) => sum + r.n, 0) })) : [];
  const tasksDone = taskWeeks.reduce((sum, w) => sum + w.n, 0);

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
  const netWorthChange =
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

  const spendMonths = financeTrend?.monthlySpend.filter((m) => m.hasHistory) ?? [];
  const unit = 10 ** decimalsForCurrency(currency), money = (minor: number) => formatMoney(Math.round(minor / unit) * unit, { currency });
  const spendGap = spendVsAverage ? Math.round(spendVsAverage.deltaValue / unit) : 0;
  const worthPct = netWorthChange ? Math.round(netWorthChange.changeRatio * 100) : null;
  const logged = activeDays === null ? null : `Something is logged on ${activeDays} of the last ${period.days} days.`;

  if (showEmptyState) return (
    <div>
      <ModuleHeader module={lens("stats")} />
      <EmptyState icon={BarChart3} message="Log a few days and this page will show you what they have in common." action={<Link href="/track" className={buttonVariants({ variant: "primary" })}>Log something</Link>} />
    </div>
  );

  return (
    <div className="panels space-y-4">
      <div>
        <ModuleHeader module={lens("stats")} />
        {doneRows ? (
          <SectionBoundary name="Your last 15 weeks">
            <Card className="cut-card mt-3 p-5">
              <h2 className={`font-display font-bold ${finding ? "text-[1.75rem] leading-tight" : "text-xl"}`}>{finding?.says ?? "Your last 15 weeks"}</h2>
              <p className="mt-2 mb-5 text-[0.9375rem] text-pretty text-text-secondary">{finding?.because ?? "The stronger the square, the more you did that day."}</p>
              <DayGrid days={doneDays(gridDays, doneRows)} />
            </Card>
          </SectionBoundary>
        ) : <SectionUnavailable name="Your last 15 weeks" />}
      </div>

      <div>
        <nav className="segs" aria-label="How far back">
          {STATS_WINDOW_OPTIONS.map((option) => <Link key={option} href={`/stats?days=${option}`} aria-current={option === period.days ? "page" : undefined}>{option} days</Link>)}
        </nav>
        {logged ? <p className="mt-3 text-[0.8125rem] text-text-muted">{logged}</p> : <div className="mt-3"><SectionUnavailable name="Days logged" /></div>}
      </div>

      {spine ? (
        <SectionBoundary name="Your areas">
          <section>
            <CardHeader title="Where your days went" />
            <ul className="space-y-1">
              {coverage.map((area) => (
                <li key={area.family} className="flex min-h-8 items-center gap-3 text-[0.9375rem]">
                  <span className="w-14 shrink-0">{area.label}</span>
                  <span aria-hidden className="h-2.5 flex-1 bg-surface-2"><span className="grow-in block h-full" style={{ width: `${ratio(area.daysTracked, period.days) * 100}%`, background: `var(--f-${area.family})` }} /></span>
                  <span data-numeric className="w-16 shrink-0 text-right text-[0.8125rem] text-text-muted">{area.daysTracked} day{area.daysTracked === 1 ? "" : "s"}</span>
                </li>
              ))}
            </ul>
          </section>
        </SectionBoundary>
      ) : <SectionUnavailable name="Your areas" />}

      {habits && habitStats ? (habits.length ? (
        <SectionBoundary name="Habits">
          <section>
            <CardHeader title="Habits" accent="habits" icon={Repeat} />
            {habitStats.scheduledCount ? <Says>You kept {percent(habitStats.rate)} of your daily habits in the last {period.days} days{previousHabitStats?.scheduledCount ? `, ${rateChange(habitStats.rate, previousHabitStats.rate, period.days)}` : ""}.</Says> : null}
            {habitTrend.length > 1 ? <Trend label="Habits kept each week" color="var(--f-habits)" points={habitTrend.map((w) => ({ label: `Week of ${shortDate(w.week)}`, value: Math.round(ratio(w.done, w.due) * 100), shown: percent(ratio(w.done, w.due)), note: `${w.done} of ${w.due}` }))} /> : null}
            <Rows className="mt-2">
              {running ? <Row href={`/habits/${running.id}`} title={running.name} detail={running.id === strongestHabit?.id ? "Your longest run, and the one you keep most" : "Your longest run going"} end={<span className="text-spark">{longestStreak} {running.streakUnit}{longestStreak === 1 ? "" : "s"}</span>} /> : null}
              {strongestHabit && strongestHabit.id !== running?.id ? <Row href={`/habits/${strongestHabit.id}`} title={strongestHabit.name} detail={`Kept most, ${strongestHabit.completedCount} of ${strongestHabit.scheduledCount}`} end={percent(strongestHabit.completionRate)} /> : null}
              {attentionHabit && attentionHabit.id !== strongestHabit?.id ? <Row href={`/habits/${attentionHabit.id}`} title={attentionHabit.name} detail={`Kept least, ${attentionHabit.completedCount} of ${attentionHabit.scheduledCount}`} end={percent(attentionHabit.completionRate)} /> : null}
            </Rows>
          </section>
        </SectionBoundary>
      ) : null) : <SectionUnavailable name="Habits" />}

      {weeks || food ? (
        <SectionBoundary name="Body">
          <section>
            <CardHeader title="Body" accent="body" icon={Dumbbell} />
            {weeks ? <Says>{workoutsInWindow ? `You worked out ${workoutsInWindow === 1 ? "once" : `${workoutsInWindow} times`} in the last ${FITNESS_WEEKS} weeks.` : `No workouts in the last ${FITNESS_WEEKS} weeks.`}</Says> : <SectionUnavailable name="Workouts" />}
            {weeks && workoutsInWindow > 0 ? <VolumeChart data={weeks} /> : null}
            {food ? (food.daysLogged ? (
              <Rows className="mt-2">
                <Row href="/food" title="Energy on a usual day" detail={`From ${food.daysLogged} day${food.daysLogged === 1 ? "" : "s"} of food`} end={food.averages.kcal ? `${Math.round(food.averages.kcal).toLocaleString("en-IN")} kcal` : "Not known"} />
                <Row href="/food" title="Protein on a usual day" end={food.averages.proteinG ? `${Math.round(food.averages.proteinG)} g` : "Not known"} />
              </Rows>
            ) : <p className="mt-3 text-[0.8125rem] text-text-muted">No food logged in the last {period.days} days.</p>) : <div className="mt-3"><SectionUnavailable name="Food" /></div>}
          </section>
        </SectionBoundary>
      ) : <><SectionUnavailable name="Workouts" /><SectionUnavailable name="Food" /></>}

      {financeTrend ? (
        <SectionBoundary name="Money">
          <section>
            <CardHeader title="Money" accent="money" icon={Wallet} />
            <Says>{!spendVsAverage ? "After a full month of spending, this compares it with your usual." : spendGap === 0 ? "You've spent what you usually have by this day of the month." : `You've spent ${money(Math.abs(spendVsAverage.deltaValue))} ${spendGap < 0 ? "less" : "more"} than you usually have by this day of the month.`}</Says>
            {spendMonths.length > 1 ? <Bars label="Spent by this day of each month" color="var(--f-money)" start="last" points={spendMonths.map((m, i) => ({ label: monthLabel(m.month, { relativeTo: today }), value: Math.abs(m.spendMinor), shown: money(Math.abs(m.spendMinor)), note: `up to ${shortDate(addMonths(today, i + 1 - spendMonths.length))}` }))} /> : null}
            <Rows className="mt-2">
              {spendVsAverage ? <Row href="/finance" title="Your usual by now" detail={`Average of the last ${priorMonthsSpend.length === 1 ? "month" : `${priorMonthsSpend.length} months`}`} end={money(spendVsAverage.avgValue)} /> : null}
              <Row href="/finance" title="Net worth" detail={worthPct === null ? undefined : worthPct === 0 ? "The same as 6 months ago" : `${Math.abs(worthPct)}% ${worthPct > 0 ? "more" : "less"} than 6 months ago`} end={formatMoney(netWorthNow, { currency })} />
            </Rows>
          </section>
        </SectionBoundary>
      ) : <SectionUnavailable name="Money" />}

      {tasks ? (
        <SectionBoundary name="Tasks">
          <section>
            <CardHeader title="Tasks" accent="tasks" icon={CheckSquare} />
            <Says>{tasksDone ? `You finished ${tasksDone} ${tasksDone === 1 ? "task" : "tasks"} in the last ${taskWeeks.length} weeks.` : `No tasks finished in the last ${taskWeeks.length} weeks.`}</Says>
            {tasksDone ? <Bars label="Tasks finished each week" color="var(--f-tasks)" points={taskWeeks.map((w) => ({ label: `Week of ${shortDate(w.week)}`, value: w.n, shown: `${w.n} finished` }))} /> : null}
            {tasks.total ? <Rows className="mt-2"><Row href="/tasks" title={`Planned in the last ${period.days} days`} detail={previousTasks?.total ? sentence(rateChange(ratio(tasks.done, tasks.total), ratio(previousTasks.done, previousTasks.total), period.days)) : undefined} end={`${tasks.done} of ${tasks.total} done`} /></Rows> : null}
          </section>
        </SectionBoundary>
      ) : <SectionUnavailable name="Tasks" />}
    </div>
  );
}

const sentence = (words: string) => words[0].toUpperCase() + words.slice(1);
