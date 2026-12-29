/**
 * summary.ts — what the money screens actually show, as pure functions.
 *
 * Every figure here is derived from the transaction rows on each read. Nothing
 * is stored: a stored running balance is wrong the moment a back-dated row is
 * edited, and you would not find out until the number stopped matching your
 * bank.
 *
 * BROWSER-PORTABLE — no db, no drizzle, no node builtins.
 */
import { compareDates, eachDay, type DateString } from "@/lib/dates";
import { sumMinor, type Minor } from "@/lib/money";

/* ------------------------------------------------------------------- types */

/** The fields of a transaction any summary here needs. Deliberately narrow. */
export type SummaryTransaction = {
  accountId: string;
  date: DateString;
  amountMinor: Minor;
  categoryId: string | null;
  /**
   * Set on both legs of a transfer. Its presence — not the category — is what
   * makes a row a transfer, because a category can be renamed or deleted and
   * the row would silently become spend.
   */
  transferGroupId: string | null;
  /** How many transactions this row adds up, when it isn't one. */
  rows?: number;
};

export type SummaryAccount = {
  id: string;
  name: string;
  openingBalanceMinor: Minor;
  archived?: boolean;
};

export type AccountBalance<A extends SummaryAccount = SummaryAccount> = A & {
  balanceMinor: Minor;
  transactionCount: number;
};

/* ---------------------------------------------------------------- balances */

/**
 * Opening balance plus every transaction on the account.
 *
 * Both legs of a transfer are included, and must be: a transfer is not income
 * or spend, but it absolutely does move each account's balance.
 */
export function accountBalances<A extends SummaryAccount>(
  accounts: readonly A[],
  transactions: readonly SummaryTransaction[],
): AccountBalance<A>[] {
  const byAccount = new Map<string, { amounts: Minor[]; count: number }>();
  for (const account of accounts) byAccount.set(account.id, { amounts: [], count: 0 });

  for (const transaction of transactions) {
    // A transaction on an account we were not given is not ours to count —
    // silently adding it would make the totals disagree with the rows shown.
    const own = byAccount.get(transaction.accountId);
    if (!own) continue;
    own.amounts.push(transaction.amountMinor);
    own.count += transaction.rows ?? 1;
  }

  return accounts.map((account) => {
    const { amounts, count } = byAccount.get(account.id)!;
    return {
      ...account,
      balanceMinor: sumMinor([account.openingBalanceMinor, ...amounts]),
      transactionCount: count,
    };
  });
}

/**
 * What everything adds up to. Debts are negative balances, so a credit card
 * subtracts here rather than needing a rule of its own.
 */
export function netWorth(balances: readonly AccountBalance[]): Minor {
  return sumMinor(balances.filter((b) => !b.archived).map((b) => b.balanceMinor));
}

/* ----------------------------------------------------------------- a month */

export type PeriodSummary = {
  /** Money in, excluding transfers. Positive. */
  incomeMinor: Minor;
  /** Money out, excluding transfers. Negative. */
  spendMinor: Minor;
  /** income + spend. Negative means you spent more than you earned. */
  netMinor: Minor;
  /** How much moved between your own accounts. Positive, one leg counted. */
  transferredMinor: Minor;
  /** Rows counted as income or spend. Transfer legs are not among them. */
  count: number;
};

const isTransfer = (t: SummaryTransaction) => t.transferGroupId !== null;

/**
 * Income, spend and net over a set of transactions.
 *
 * **Transfers are excluded.** Moving ₹50,000 from current to savings writes
 * two rows, −50,000 and +50,000. Counted naively that is ₹50,000 of spending
 * AND ₹50,000 of income in the same month, which would make every summary
 * meaningless the first time you paid a credit card bill.
 *
 * They are reported separately as `transferredMinor` rather than dropped, so
 * "where did the money go" still has an answer.
 */
export function summarise(
  transactions: readonly SummaryTransaction[],
): PeriodSummary {
  const real = transactions.filter((t) => !isTransfer(t));
  const incomeMinor = sumMinor(
    real.filter((t) => t.amountMinor > 0).map((t) => t.amountMinor),
  );
  const spendMinor = sumMinor(
    real.filter((t) => t.amountMinor < 0).map((t) => t.amountMinor),
  );

  /*
   * One leg per transfer, not two. Summing the negative legs would double-count
   * a pair; summing absolute values would double it outright.
   */
  const seen = new Set<string>();
  let transferredMinor = 0;
  for (const t of transactions) {
    if (!t.transferGroupId || seen.has(t.transferGroupId)) continue;
    seen.add(t.transferGroupId);
    transferredMinor = sumMinor([transferredMinor, Math.abs(t.amountMinor)]);
  }

  return {
    incomeMinor,
    spendMinor,
    netMinor: sumMinor([incomeMinor, spendMinor]),
    transferredMinor,
    count: real.length,
  };
}

/** Spending so far at the end of each day from `from` to `to`. Positive, and transfers left out as in `summarise`. */
export function runningSpend(transactions: readonly SummaryTransaction[], from: DateString, to: DateString): Minor[] {
  const byDay = new Map<DateString, Minor>();
  for (const t of transactions) if (!isTransfer(t) && t.amountMinor < 0) byDay.set(t.date, (byDay.get(t.date) ?? 0) - t.amountMinor);
  let total = 0;
  return eachDay(from, to).map((day) => (total = sumMinor([total, byDay.get(day) ?? 0])));
}

/* -------------------------------------------------------------- categories */

export type CategoryTotal = {
  categoryId: string | null;
  name: string;
  color: string | null;
  /** Positive: what was spent, sign removed for display and comparison. */
  amountMinor: Minor;
  count: number;
  /** 0–1 of the period's total spend. 0 when nothing was spent. */
  share: number;
};

export type NamedCategory = { id: string; name: string; color?: string | null };

/**
 * Spend per category, largest first — the answer to "where did it go".
 *
 * Expenses only. Income has its own shape and mixing the two produces a chart
 * where salary dwarfs every other bar and nothing else is legible.
 * Uncategorised spend is kept as its own row rather than hidden: a bucket you
 * cannot see is a bucket you never tidy.
 */
export function spendByCategory(
  transactions: readonly SummaryTransaction[],
  categories: readonly NamedCategory[],
  { uncategorisedLabel = "Uncategorised" } = {},
): CategoryTotal[] {
  const named = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, { amountMinor: Minor; count: number }>();

  for (const t of transactions) {
    if (isTransfer(t) || t.amountMinor >= 0) continue;
    const key = t.categoryId ?? "";
    const current = totals.get(key) ?? { amountMinor: 0, count: 0 };
    totals.set(key, {
      amountMinor: sumMinor([current.amountMinor, -t.amountMinor]),
      count: current.count + 1,
    });
  }

  const total = sumMinor([...totals.values()].map((v) => v.amountMinor));

  return [...totals.entries()]
    .map(([key, value]) => {
      const category = key ? named.get(key) : undefined;
      return {
        categoryId: key || null,
        name: category?.name ?? uncategorisedLabel,
        color: category?.color ?? null,
        amountMinor: value.amountMinor,
        count: value.count,
        share: total === 0 ? 0 : value.amountMinor / total,
      };
    })
    .sort((a, b) => b.amountMinor - a.amountMinor || a.name.localeCompare(b.name));
}

/* ------------------------------------------------------------------- lists */

export type DayGroup<T> = { date: DateString; transactions: T[]; netMinor: Minor };

/**
 * Group a transaction list into days, newest day first, for a ledger view.
 * Within a day the given order is kept, so the caller decides the tie-break.
 */
export function groupByDay<T extends { date: DateString; amountMinor: Minor }>(
  transactions: readonly T[],
): DayGroup<T>[] {
  const byDate = new Map<DateString, T[]>();
  for (const t of transactions) {
    const bucket = byDate.get(t.date);
    if (bucket) bucket.push(t);
    else byDate.set(t.date, [t]);
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => compareDates(b, a))
    .map(([date, rows]) => ({
      date,
      transactions: rows,
      netMinor: sumMinor(rows.map((t) => t.amountMinor)),
    }));
}

/**
 * Compare two periods' spending. Positive `changeRatio` means you spent more.
 *
 * Returns null when there is nothing to compare against — a first month has no
 * trend, and inventing one ("up ∞%") is worse than saying nothing.
 */
export function compareSpend(
  current: PeriodSummary,
  previous: PeriodSummary,
): { deltaMinor: Minor; changeRatio: number } | null {
  if (previous.spendMinor === 0) return null;
  const deltaMinor = sumMinor([-current.spendMinor, previous.spendMinor]);
  return {
    deltaMinor,
    changeRatio: deltaMinor / Math.abs(previous.spendMinor),
  };
}
