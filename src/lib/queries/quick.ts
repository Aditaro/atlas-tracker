import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { reminders, userPreferences } from "@/db/schema";
import { MODULES, type ModuleKey } from "@/config/modules";
import { addDays, dayOfWeek, type DateString } from "@/lib/dates";
import { partOrder, type Repeat, type Times } from "@/lib/quick-shared";
import { hhmmNow } from "@/lib/reminders";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { getAccounts } from "@/lib/queries/finance";
import { getGoalSummaries } from "@/lib/queries/goals";
import { getMoneyChoices } from "@/lib/queries/investments";
import { listSeries } from "@/lib/queries/metrics";
import { getTypedDays } from "@/lib/queries/nutrition";
import { getProgress } from "@/lib/queries/progress";
import { getRegularMoney } from "@/lib/queries/regular-money";
import { getTodayHabits, userToday } from "@/lib/queries/today";
import { getTodayTasks } from "@/lib/queries/today-extras";

export type Quick = Awaited<ReturnType<typeof getQuick>>;

/** When today's things come up: their reminders first, then for a habit the middle of when it was logged this month. */
async function getTimes(userId: string, today: DateString): Promise<Times> {
  const [set, usual] = await Promise.all([
    db.select({ id: sql<string>`coalesce(${reminders.habitId}, ${reminders.taskId}, ${reminders.seriesId})`, at: reminders.timeOfDay, weekdays: reminders.weekdays }).from(reminders)
      .where(and(eq(reminders.userId, userId), eq(reminders.enabled, true), inArray(reminders.kind, ["habit", "task", "measure"]))),
    // A day filled in later says nothing about when it happened.
    db.execute<{ id: string; at: string }>(sql`
      select l.habit_id as id, percentile_disc(0.5) within group (order by to_char(l.created_at at time zone u.timezone, 'HH24:MI')) as at
      from habit_logs l join habits h on h.id = l.habit_id join users u on u.id = h.user_id
      where h.user_id = ${userId} and not h.archived and l.date > ${today}::date - 30 and (l.created_at at time zone u.timezone)::date = l.date
      group by l.habit_id having count(*) >= 5`),
  ]);
  const times: Times = Object.fromEntries(usual.map((u) => [u.id, { at: u.at, reminder: false }]));
  // The earliest of several, so the first one has its say.
  for (const r of set.filter((x) => !x.weekdays || x.weekdays.includes(dayOfWeek(today))).sort((a, b) => b.at.localeCompare(a.at))) times[r.id] = { at: r.at, reminder: true };
  return times;
}

/** The purchase you log most, for the same amount: three times or more in a month, and not yet today. Only ones typed in, so nothing a bank file or a bill brings is logged twice. */
async function getRepeat(userId: string, today: DateString): Promise<Repeat | null> {
  const [row] = await db.execute<Repeat>(sql`
    select coalesce(max(t.payee), max(c.name)) as payee, t.category_id as "categoryId", t.account_id as "accountId", -t.amount_minor as "amountMinor", count(*)::int as times
    from transactions t join accounts a on a.id = t.account_id left join categories c on c.id = t.category_id
    where t.user_id = ${userId} and t.date > ${today}::date - 31 and t.date <= ${today}::date and t.amount_minor < 0 and t.source = 'manual' and not t.invested and t.transfer_group_id is null
      and not a.archived and coalesce(t.payee, c.name) is not null
    group by lower(trim(t.payee)), t.category_id, t.account_id, t.amount_minor
    having count(*) >= 3 and max(t.date) < ${today}::date
    order by count(*) desc, max(t.date) desc limit 1`);
  return row ?? null;
}

/** Whatever is active today and can be filled in on the spot. */
export async function getQuick(user: { id: string; timezone: string; currency: string }) {
  const today = userToday(user.timezone), yesterday = addDays(today, -1);
  const [preferences, habits, progression, challenges, series, typed, tasks, regular, accounts, goals, choices, times, repeat] = await Promise.all([
    db.select({ hidden: userPreferences.quickHidden, order: userPreferences.quickOrder, links: userPreferences.quickLinks }).from(userPreferences).where(eq(userPreferences.userId, user.id)).limit(1),
    getTodayHabits(user.id, today), getProgress(user.id), getChallengeSummaries(user.id, today), listSeries(user.id, today),
    getTypedDays(user.id, yesterday, today), getTodayTasks(user.id, today), getRegularMoney(user.id, today), getAccounts(user.id), getGoalSummaries(user.id, today), getMoneyChoices(user.id, today),
    getTimes(user.id, today), getRepeat(user.id, today),
  ]);
  return {
    userId: user.id, today, yesterday, currency: user.currency, now: hhmmNow(user.timezone), times, repeat,
    hidden: preferences[0]?.hidden ?? [],
    order: partOrder(preferences[0]?.order ?? []),
    links: (preferences[0]?.links ?? []).filter((k): k is ModuleKey => k in MODULES),
    habits, progression, tasks,
    challenges: challenges.filter((c) => c.attempt?.outcome === "in_progress" && c.progress?.outcome !== "completed"),
    measures: series.filter((s) => !s.archived).map((s) => ({ id: s.id, name: s.name, unit: s.unit, value: s.today })),
    goals: goals.filter((g) => g.byNotes && g.status === "active").map((g) => ({ id: g.id, title: g.title, today: g.notes.find((n) => n.date === today)?.body ?? null })),
    macros: { [today]: typed.get(today) ?? null, [yesterday]: typed.get(yesterday) ?? null },
    regular: regular.filter((r) => r.active && (r.inDays <= 0 || r.doneOn)),
    accounts: accounts.map((a) => ({ id: a.id, name: a.name, type: a.type })),
    choices,
  };
}
