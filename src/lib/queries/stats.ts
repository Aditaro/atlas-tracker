import "server-only";

import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts as accountsTable, calendarItems, tasks } from "@/db/schema";
import { addDays, addMonths, toDateString, type DateString } from "@/lib/dates";
import { monthlySpendSeries, netWorthTrend, type NetWorthAccount } from "@/lib/stats/finance";
import type { DoneKind } from "@/lib/stats/done";
import { getAccounts, getLedger, type AccountRow } from "@/lib/queries/finance";

/** Everything the Stats page reads, beyond what the module pages already expose. */

/**
 * Distinct days with any `calendar_items` row, over an inclusive date range.
 *
 * This follows the same definition `getSpineDays` (queries/today.ts) already
 * uses for the day spine — a scheduled-but-not-done task or a plain event
 * counts too, not only something explicitly "completed". Kept consistent
 * with the spine rather than inventing a stricter definition just for this
 * headline number, which would make the two disagree over the same data.
 */
export async function getActiveDayCount(
  userId: string,
  from: DateString,
  to: DateString,
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(distinct ${calendarItems.date})::int` })
    .from(calendarItems)
    .where(
      and(
        eq(calendarItems.userId, userId),
        gte(calendarItems.date, from),
        lte(calendarItems.date, to),
      ),
    );
  return row?.count ?? 0;
}

/**
 * Tasks scheduled in a window, done vs total.
 *
 * A cancelled task was never going to complete, so it's excluded from the
 * denominator entirely rather than counted as a miss.
 */
export async function getTaskCompletion(
  userId: string,
  from: DateString,
  to: DateString,
): Promise<{ total: number; done: number }> {
  const [row] = await db
    .select({
      total: sql<number>`count(*) filter (where ${tasks.status} <> 'cancelled')::int`,
      done: sql<number>`count(*) filter (where ${tasks.status} = 'done')::int`,
    })
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, userId),
        gte(tasks.scheduledFor, from),
        lte(tasks.scheduledFor, to),
      ),
    );
  return { total: row?.total ?? 0, done: row?.done ?? 0 };
}

/** What you did yourself on each day, by kind. Plans, bank rows and measures aren't something done, so they aren't here. */
export async function getDoneDays(userId: string, from: DateString, to: DateString, timezone: string) {
  const own = (table: string, day = "date") => sql`from ${sql.identifier(table)} where user_id = ${userId} and ${sql.identifier(day)} between ${from}::date and ${to}::date`;
  const at = (column: string) => sql`(${sql.identifier(column)} at time zone ${timezone})::date`;
  return db.execute<{ date: DateString; kind: DoneKind; n: number }>(sql`
    select date::text as date, kind, count(*)::int as n from (
      select l.date, 'habit' as kind from habit_logs l join habits h on h.id = l.habit_id
        where h.user_id = ${userId} and h.kind = 'build' and l.date between ${from}::date and ${to}::date and l.value >= coalesce(h.target_value, 1)
      union all select ${at("completed_at")}, 'task' from tasks where user_id = ${userId} and ${at("completed_at")} between ${from}::date and ${to}::date
      union all select date, 'workout' ${own("workouts")} and ended_at is not null
      union all select ${at("started_at")}, 'focus' from study_sessions where user_id = ${userId} and ${at("started_at")} between ${from}::date and ${to}::date
      union all select date, 'note' ${own("notes")} and not archived
      union all select date, 'sit' ${own("meditation_sessions")}
      union all select date, 'problem' ${own("practice_problems")}
      union all select s.date, 'hobby' from hobby_sessions s join hobbies h on h.id = s.hobby_id where h.user_id = ${userId} and s.date between ${from}::date and ${to}::date
      union all (select date, 'food' ${own("food_entries")} union select date, 'food' ${own("macro_days")})
    ) done group by 1, 2 order by 1`);
}

export type FinanceTrend = {
  accounts: AccountRow[];
  /** Oldest first, ending with the current (partial) month. */
  monthlySpend: { month: DateString; spendMinor: number; hasHistory: boolean }[];
  /** [6 months ago, today] — only the two points the Money card compares. */
  netWorthByMonth: { date: DateString; netWorthMinor: number }[];
};

/**
 * The inputs to the Money card: spend vs 3-month average, and net worth vs 6
 * months ago. Balances need full transaction history (a balance is a
 * position, not a period) — same reasoning as `getMonthView`.
 */
export async function getFinanceTrend(
  userId: string,
  today: DateString,
): Promise<FinanceTrend> {
  // A day-clamped "6 months ago", the same idiom `getMonthView` uses for its
  // own "same point last month" cutoff — not a month-end, which drifts by up
  // to a month depending on where in the month `today` falls.
  const sixMonthsAgo = addMonths(today, -6);

  const [accounts, createdRows, rows] = await Promise.all([
    getAccounts(userId, { includeArchived: true }),
    db
      .select({ id: accountsTable.id, createdAt: accountsTable.createdAt })
      .from(accountsTable)
      .where(eq(accountsTable.userId, userId)),
    getLedger(userId, addDays(sixMonthsAgo, 1)),
  ]);

  const createdAtById = new Map(createdRows.map((a) => [a.id, toDateString(a.createdAt)]));
  const accountsWithCreatedAt: NetWorthAccount[] = accounts.map((a) => ({
    ...a,
    // Falls back to today, which excludes the account from every past
    // snapshot, rather than guessing it existed all along.
    createdAt: createdAtById.get(a.id) ?? today,
  }));

  return {
    accounts,
    monthlySpend: monthlySpendSeries(rows, today, 4),
    netWorthByMonth: netWorthTrend(accountsWithCreatedAt, rows, [sixMonthsAgo, today]),
  };
}
