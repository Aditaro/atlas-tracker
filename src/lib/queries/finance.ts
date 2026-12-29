import "server-only";

import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { notSpending } from "@/lib/queries/not-spending";
import { accounts, categories, transactions } from "@/db/schema";
import {
  addMonths,
  endOfMonth,
  isSameMonth,
  minDate,
  startOfMonth,
  type DateString,
} from "@/lib/dates";
import {
  accountBalances,
  compareSpend,
  netWorth,
  runningSpend,
  spendByCategory,
  summarise,
  type AccountBalance,
  type CategoryTotal,
  type PeriodSummary,
  type SummaryTransaction,
} from "@/lib/finance/summary";
import type { AccountType, CategoryKind } from "@/lib/finance/shared";

/** Everything the money screens read. One batched query per screen, never N. */

export type AccountRow = {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  openingBalanceMinor: number;
  keepMinimumMinor: number | null;
  color: string | null;
  archived: boolean;
};

export type CategoryRow = {
  id: string;
  name: string;
  kind: CategoryKind;
  parentId: string | null;
  color: string | null;
  archived: boolean;
};

export type TransactionRow = {
  id: string;
  date: DateString;
  amountMinor: number;
  payee: string | null;
  note: string | null;
  cleared: boolean;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  transferGroupId: string | null;
  tags: string[];
};

/* ----------------------------------------------------------------- reading */

export async function getAccounts(
  userId: string,
  { includeArchived = false } = {},
): Promise<AccountRow[]> {
  const rows = await db
    .select({
      id: accounts.id,
      name: accounts.name,
      type: accounts.type,
      currency: accounts.currency,
      openingBalanceMinor: accounts.openingBalanceMinor,
      keepMinimumMinor: accounts.keepMinimumMinor,
      color: accounts.color,
      archived: accounts.archived,
    })
    .from(accounts)
    .where(
      includeArchived
        ? eq(accounts.userId, userId)
        : and(eq(accounts.userId, userId), eq(accounts.archived, false)),
    )
    .orderBy(asc(accounts.archived), asc(accounts.sort), asc(accounts.createdAt));
  return rows;
}

export async function getCategories(
  userId: string,
  { includeArchived = false } = {},
): Promise<CategoryRow[]> {
  return db
    .select({
      id: categories.id,
      name: categories.name,
      kind: categories.kind,
      parentId: categories.parentId,
      color: categories.color,
      archived: categories.archived,
    })
    .from(categories)
    .where(
      includeArchived
        ? eq(categories.userId, userId)
        : and(eq(categories.userId, userId), eq(categories.archived, false)),
    )
    .orderBy(asc(categories.kind), asc(categories.sort), asc(categories.name));
}

/** Categories in use, by name, for a picker. */
export async function getCategoryChoices(userId: string): Promise<Pick<CategoryRow, "id" | "name" | "kind">[]> {
  return db.select({ id: categories.id, name: categories.name, kind: categories.kind }).from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.archived, false))).orderBy(asc(categories.name));
}

const selection = {
  id: transactions.id,
  date: transactions.date,
  amountMinor: transactions.amountMinor,
  payee: transactions.payee,
  note: transactions.note,
  cleared: transactions.cleared,
  accountId: transactions.accountId,
  accountName: accounts.name,
  categoryId: transactions.categoryId,
  categoryName: categories.name,
  categoryColor: categories.color,
  transferGroupId: transactions.transferGroupId,
  tags: transactions.tags,
};

/**
 * Transactions in a date range, newest first.
 *
 * Joined to accounts and categories here rather than resolved per row on the
 * page — the N+1 that turns a month view into ninety queries.
 */
export async function getTransactions(
  userId: string,
  {
    from,
    to,
    accountId,
    limit = 200,
  }: { from?: DateString; to?: DateString; accountId?: string; limit?: number } = {},
): Promise<TransactionRow[]> {
  const filters = [eq(transactions.userId, userId)];
  if (from) filters.push(gte(transactions.date, from));
  if (to) filters.push(lte(transactions.date, to));
  if (accountId) filters.push(eq(transactions.accountId, accountId));

  return db
    .select(selection)
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(...filters))
    // Same-day rows fall back to insertion order so a ledger stays stable
    // across reloads instead of shuffling.
    .orderBy(desc(transactions.date), desc(transactions.createdAt))
    .limit(limit);
}

export async function getTransaction(
  userId: string,
  id: string,
): Promise<TransactionRow | null> {
  const [row] = await db
    .select(selection)
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
    .limit(1);
  return row ?? null;
}

/** Both legs of a transfer, given either one. Empty for a plain transaction. */
export async function getTransferLegs(
  userId: string,
  transferGroupId: string,
): Promise<TransactionRow[]> {
  return db
    .select(selection)
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.transferGroupId, transferGroupId),
      ),
    )
    .orderBy(asc(transactions.amountMinor));
}

/**
 * Categories ordered by how often you have actually used them lately.
 *
 * Alphabetical is the wrong order for a picker: a category tree of thirty
 * rows makes you hunt for "Groceries" every single time, and the categories
 * you reach for are a handful you reach for constantly. This is the same idea
 * as the food module's frequent list.
 *
 * Unused categories keep their place at the end rather than disappearing —
 * a category you created and cannot find is worse than one you scroll to.
 */
export async function getCategoriesByUse(
  userId: string,
  since: DateString,
): Promise<(CategoryRow & { uses: number })[]> {
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      kind: categories.kind,
      parentId: categories.parentId,
      color: categories.color,
      archived: categories.archived,
      uses: sql<number>`count(${transactions.id})::int`,
    })
    .from(categories)
    .leftJoin(
      transactions,
      and(
        eq(transactions.categoryId, categories.id),
        // Scoped even though both writers already check the category is
        // yours — a ranking that silently counted someone else's rows would
        // be invisible, and the next writer (CSV import) is the one that
        // forgets.
        eq(transactions.userId, userId),
        gte(transactions.date, since),
      ),
    )
    .where(and(eq(categories.userId, userId), eq(categories.archived, false)))
    .groupBy(
      categories.id,
      categories.name,
      categories.kind,
      categories.parentId,
      categories.color,
      categories.archived,
      categories.sort,
    )
    .orderBy(desc(sql`count(${transactions.id})`), asc(categories.sort), asc(categories.name));
  return rows;
}

/* ---------------------------------------------------------- the money page */

export type MonthView = {
  /** First day of the month shown. */
  month: DateString;
  accounts: AccountBalance<AccountRow>[];
  netWorthMinor: number;
  summary: PeriodSummary;
  /** The part of the spending that went on a credit card. Positive. */
  onCardMinor: number;
  /** Same shape for the month before, for the "vs last month" line. */
  previous: PeriodSummary;
  change: { deltaMinor: number; changeRatio: number } | null;
  /**
   * Whether `previous` covers the whole of last month or only as far into it
   * as we are into this one. The wording depends on it, and getting this wrong
   * makes the first of every month announce a huge saving.
   */
  comparedTo: "whole-month" | "same-point";
  /** Spending so far at the end of each day: this month up to today, and all of the month before. */
  running: number[];
  runningBefore: number[];
  byCategory: CategoryTotal[];
  recent: TransactionRow[];
};

/**
 * Every transaction from `since` on, and one row per account that adds up all those before it: a balance needs the
 * full history, a period doesn't. With no `since`, one row per account is all there is.
 */
export async function getLedger(userId: string, since?: DateString): Promise<SummaryTransaction[]> {
  const mine = eq(transactions.userId, userId);
  const before = db
    .select({
      accountId: transactions.accountId,
      date: sql<DateString>`min(${transactions.date})`.as("date"),
      amountMinor: sql<number>`sum(${transactions.amountMinor})`.mapWith(Number).as("amount_minor"),
      categoryId: sql<string | null>`null::uuid`.as("category_id"),
      transferGroupId: sql<string | null>`null::uuid`.as("transfer_group_id"),
      rows: sql<number>`count(*)::int`.as("rows"),
    })
    .from(transactions)
    .where(since ? and(mine, lt(transactions.date, since)) : mine)
    .groupBy(transactions.accountId);
  if (!since) return before;
  return before.unionAll(
    db.select({
      accountId: transactions.accountId, date: sql<DateString>`${transactions.date}`.as("date"), amountMinor: sql<number>`${transactions.amountMinor}`.mapWith(Number).as("amount_minor"),
      categoryId: sql<string | null>`${transactions.categoryId}`.as("category_id"), transferGroupId: sql<string | null>`${notSpending}`.as("transfer_group_id"), rows: sql<number>`1`.as("rows"),
    }).from(transactions).where(and(mine, gte(transactions.date, since))),
  );
}

/**
 * Everything `/finance` shows, in four queries.
 *
 * Balances are computed from EVERY transaction on the account, not just this
 * month's — a balance is a position, not a period. The summary and the
 * category rollup use the month's rows only.
 */
export async function getMonthView(
  userId: string,
  today: DateString,
  monthAnchor: DateString = today,
): Promise<MonthView> {
  const month = startOfMonth(monthAnchor);
  const monthEnd = endOfMonth(month);
  const previousMonth = addMonths(month, -1);

  const [accountRows, categoryRows, rows] = await Promise.all([
    getAccounts(userId, { includeArchived: true }),
    getCategories(userId, { includeArchived: true }),
    getLedger(userId, previousMonth),
  ]);

  const balances = accountBalances(accountRows, rows);

  /*
   * A month in progress is compared against the SAME STRETCH of last month,
   * not all of it. On the 1st, "you have spent ₹1.3 lakh less than last month"
   * is true and useless — it compares one day against thirty-one, and would
   * congratulate you every month for the first three weeks.
   */
  const partial = isSameMonth(month, today);
  const comparedTo = partial ? "same-point" : "whole-month";
  const previousEnd = partial
    ? minDate(addMonths(today, -1), endOfMonth(previousMonth))
    : endOfMonth(previousMonth);

  // Date strings sort lexicographically, so a range check needs no parsing —
  // and the bounds are computed once rather than per row.
  const thisMonth = rows.filter((t) => t.date >= month && t.date <= monthEnd);
  const lastMonth = rows.filter(
    (t) => t.date >= previousMonth && t.date <= previousEnd,
  );

  const summary = summarise(thisMonth);
  const previous = summarise(lastMonth);

  const cards = new Set(accountRows.filter((a) => a.type === "credit_card").map((a) => a.id));

  return {
    month,
    onCardMinor: -summarise(thisMonth.filter((t) => cards.has(t.accountId))).spendMinor,
    accounts: balances,
    netWorthMinor: netWorth(balances),
    summary,
    previous,
    change: compareSpend(summary, previous),
    comparedTo,
    running: runningSpend(thisMonth, month, partial ? today : monthEnd),
    runningBefore: runningSpend(rows, previousMonth, endOfMonth(previousMonth)),
    byCategory: spendByCategory(thisMonth, categoryRows),
    recent: await getTransactions(userId, {
      from: month,
      to: monthEnd,
      limit: 40,
    }),
  };
}

/** The tags you use on money, most used first. */
export async function getMoneyTags(userId: string, since?: DateString): Promise<string[]> {
  const tag = sql<string>`unnest(${transactions.tags})`;
  const rows = await db.select({ tag, uses: sql<number>`count(*)::int` }).from(transactions).where(and(eq(transactions.userId, userId), since ? gte(transactions.date, since) : undefined)).groupBy(sql`1`).orderBy(sql`2 desc, 1`).limit(12);
  return rows.map((r) => r.tag);
}

/** The account ids a user owns, for validating a write before it lands. */
export async function ownedAccountIds(
  userId: string,
  ids: readonly string[],
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), inArray(accounts.id, [...ids])));
  return new Set(rows.map((r) => r.id));
}

/** True when this category exists and belongs to the user. */
export async function ownsCategory(
  userId: string,
  categoryId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
    .limit(1);
  return Boolean(row);
}
