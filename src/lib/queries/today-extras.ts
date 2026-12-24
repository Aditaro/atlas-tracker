import "server-only";

import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { notSpending } from "@/lib/queries/not-spending";
import { accounts, minimumChecks, tasks, transactions } from "@/db/schema";
import type { DateString } from "@/lib/dates";
import type { AccountType, MinimumCheckData } from "@/lib/finance/shared";
import { getMoneyChoices, type MoneyChoices } from "@/lib/queries/investments";

/**
 * The Money strip and Plan section on Today.
 *
 * Kept apart from today.ts so the dashboard's habit path stays readable —
 * these are different questions of different tables.
 */
export type MoneyAccount = { id: string; name: string; type: AccountType; balanceMinor: number; minimumMinor: number | null };

export type MoneySnapshot = {
  currency: string;
  accounts: MoneyAccount[];
  /** The "did I keep the minimum?" checks, one per account that has a minimum set. */
  minimums: MinimumCheckData[];
  monthInMinor: number;
  monthOutMinor: number;
  choices: MoneyChoices;
};

export async function getMoneySnapshot(
  userId: string,
  today: DateString,
  currency: string,
): Promise<MoneySnapshot> {
  // Balance is the opening balance plus every transaction on the account.
  // "accounts"."id" is spelled out: Drizzle writes a bare "id" here, which inside the
  // subquery means the transaction's own id and silently sums nothing.
  // Integer minor units throughout — never divide by 100 before display.
  const rows = await db
    .select({
      id: accounts.id,
      name: accounts.name,
      type: accounts.type,
      minimumMinor: accounts.keepMinimumMinor,
      balanceMinor: sql<number>`(
        ${accounts.openingBalanceMinor}
        + coalesce((
            select sum(t.amount_minor)
            from ${transactions} t
            where t.account_id = "accounts"."id"
          ), 0)
      )::int`,
    })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.archived, false)))
    .orderBy(asc(accounts.sort));

  const monthStart = `${today.slice(0, 7)}-01` as DateString;

  /*
   * Transfers move money between your own accounts, so counting them as
   * income and spending would inflate both sides. The two legs share a
   * transfer_group_id, and excluding them is the single easiest mistake to
   * make on this screen.
   */
  const [totals] = await db
    .select({
      inMinor: sql<number>`coalesce(sum(case when ${transactions.amountMinor} > 0 then ${transactions.amountMinor} else 0 end), 0)::int`,
      outMinor: sql<number>`coalesce(sum(case when ${transactions.amountMinor} < 0 then -${transactions.amountMinor} else 0 end), 0)::int`,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(
      and(
        eq(accounts.userId, userId),
        gte(transactions.date, monthStart),
        lte(transactions.date, today),
        sql`${notSpending} is null`,
      ),
    );

  const watched = rows.filter((a) => a.minimumMinor !== null);
  const [lows, ticks] = watched.length
    ? await Promise.all([
        // Lowest end-of-day balance this month, counting the balance the month began with.
        db.execute<{ id: string; low: number }>(sql`
          select id, min(low)::int as low from (
            select a.id, a.opening_balance_minor + coalesce((select sum(t.amount_minor) from transactions t where t.account_id = a.id and t.date < ${monthStart}::date), 0)
              + coalesce(sum(d.amount) over (partition by a.id order by d.date), 0) as low
            from accounts a
            left join lateral (
              select ${monthStart}::date as date, 0::bigint as amount
              union all select t.date, sum(t.amount_minor) from transactions t where t.account_id = a.id and t.date between ${monthStart}::date and ${today}::date group by t.date
            ) d on true
            where a.user_id = ${userId} and a.keep_minimum_minor is not null
          ) x group by id`),
        db.select({ id: minimumChecks.accountId }).from(minimumChecks).where(and(inArray(minimumChecks.accountId, watched.map((a) => a.id)), eq(minimumChecks.month, monthStart))),
      ])
    : [[], []];

  return {
    currency,
    choices: await getMoneyChoices(userId, today),
    accounts: rows,
    minimums: watched.map((a) => ({ id: a.id, name: a.name, minimumMinor: a.minimumMinor!, balanceMinor: a.balanceMinor, lowestMinor: lows.find((l) => l.id === a.id)?.low ?? a.balanceMinor, kept: ticks.some((t) => t.id === a.id) })),
    monthInMinor: totals?.inMinor ?? 0,
    monthOutMinor: totals?.outMinor ?? 0,
  };
}


export type TodayTask = {
  id: string;
  title: string;
  scheduledFor: DateString;
  priority: "none" | "low" | "medium" | "high" | "urgent";
};

/** Open tasks that need attention today, including late tasks, never someday. */
export async function getTodayTasks(userId: string, today: DateString): Promise<TodayTask[]> {
  return db
    .select({ id: tasks.id, title: tasks.title, scheduledFor: tasks.scheduledFor, priority: tasks.priority })
    .from(tasks)
    .where(and(eq(tasks.userId, userId), inArray(tasks.status, ["todo", "in_progress"]), lte(tasks.scheduledFor, today)))
    .orderBy(asc(tasks.scheduledFor), asc(tasks.sort))
    .limit(5)
    .then((rows) => rows.flatMap((row) => row.scheduledFor ? [{ ...row, scheduledFor: row.scheduledFor }] : []));
}
