import "server-only";

import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { notSpending } from "@/lib/queries/not-spending";
import { accounts as accountsTable, calendarItems, tasks, transactions } from "@/db/schema";
import { addMonths, toDateString, type DateString } from "@/lib/dates";
import type { SummaryTransaction } from "@/lib/finance/summary";
import { monthlySpendSeries, netWorthTrend, type NetWorthAccount } from "@/lib/stats/finance";
import { getAccounts, type AccountRow } from "@/lib/queries/finance";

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
  const [accounts, createdRows, rows] = await Promise.all([
    getAccounts(userId, { includeArchived: true }),
    db
      .select({ id: accountsTable.id, createdAt: accountsTable.createdAt })
      .from(accountsTable)
      .where(eq(accountsTable.userId, userId)),
    db
      .select({
        accountId: transactions.accountId,
        date: transactions.date,
        amountMinor: transactions.amountMinor,
        categoryId: transactions.categoryId,
        transferGroupId: notSpending,
      })
      .from(transactions)
      .where(eq(transactions.userId, userId)),
  ]);

  const summaryTx = rows as SummaryTransaction[];
  const createdAtById = new Map(createdRows.map((a) => [a.id, toDateString(a.createdAt)]));
  const accountsWithCreatedAt: NetWorthAccount[] = accounts.map((a) => ({
    ...a,
    // Falls back to today, which excludes the account from every past
    // snapshot, rather than guessing it existed all along.
    createdAt: createdAtById.get(a.id) ?? today,
  }));

  // A day-clamped "6 months ago", the same idiom `getMonthView` uses for its
  // own "same point last month" cutoff — not a month-end, which drifts by up
  // to a month depending on where in the month `today` falls.
  const sixMonthsAgo = addMonths(today, -6);

  return {
    accounts,
    monthlySpend: monthlySpendSeries(summaryTx, today, 4),
    netWorthByMonth: netWorthTrend(accountsWithCreatedAt, summaryTx, [sixMonthsAgo, today]),
  };
}
