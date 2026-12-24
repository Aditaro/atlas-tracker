/**
 * Money figures for the Stats page — a snapshot-over-time and a month-over-
 * month series, both built on the same primitives `finance/summary.ts`
 * already uses for the /finance page, so the numbers can never disagree.
 *
 * BROWSER-PORTABLE — no db, no drizzle, no node builtins.
 */
import {
  addMonths,
  endOfMonth,
  minDate,
  startOfMonth,
  type DateString,
} from "@/lib/dates";
import {
  accountBalances,
  netWorth,
  summarise,
  type SummaryAccount,
  type SummaryTransaction,
} from "@/lib/finance/summary";

export type NetWorthAccount = SummaryAccount & { createdAt: DateString };

/**
 * Net worth as of each given date, oldest first if `asOfDates` is.
 *
 * A transaction dated exactly on the cutoff counts — `<=`, not `<` — the same
 * inclusive rule `getMonthView` uses for a month's own end.
 *
 * An account is excluded from a cutoff that falls before its `createdAt`.
 * Without this, a brand-new account's opening balance — which has no
 * transaction before the cutoff to net against — would be counted as if it
 * had existed at every past snapshot, the same phantom-history problem
 * `spendInMonth`'s `hasHistory` guards against for spend.
 */
export function netWorthTrend(
  accounts: readonly NetWorthAccount[],
  transactions: readonly SummaryTransaction[],
  asOfDates: readonly DateString[],
): { date: DateString; netWorthMinor: number }[] {
  return asOfDates.map((asOf) => {
    const existedByThen = accounts.filter((a) => a.createdAt <= asOf);
    const upTo = transactions.filter((t) => t.date <= asOf);
    return {
      date: asOf,
      netWorthMinor: netWorth(accountBalances(existedByThen, upTo)),
    };
  });
}

/**
 * Spend for the month `monthsBack` months before `today`'s month, capped to
 * the same day-of-month as today.
 *
 * This is `getMonthView`'s "same point in time" comparison — comparing a
 * partial current month against a whole prior one flatters every month for
 * its first three weeks — generalized from one prior month to any number, so
 * a "vs 3-month average" card doesn't quietly reintroduce that bug.
 *
 * `hasHistory` is false when there is no transaction on record by the end of
 * this window — i.e. the month predates the account entirely, rather than
 * being a month the account was open for and genuinely spent nothing in.
 * Without this, a brand-new account's "3-month average" would average in two
 * phantom zero-spend months it couldn't possibly have had, understating the
 * average and overstating the "vs average" swing — the same failure mode
 * `compareSpend` already guards against for a single prior month.
 */
export function spendInMonth(
  transactions: readonly SummaryTransaction[],
  today: DateString,
  monthsBack: number,
): { month: DateString; spendMinor: number; hasHistory: boolean } {
  const month = addMonths(startOfMonth(today), -monthsBack);
  const cutoff = minDate(addMonths(today, -monthsBack), endOfMonth(month));
  const inMonth = transactions.filter((t) => t.date >= month && t.date <= cutoff);
  const earliest = transactions.reduce<DateString | null>(
    (min, t) => (min === null || t.date < min ? t.date : min),
    null,
  );
  return {
    month,
    spendMinor: summarise(inMonth).spendMinor,
    hasHistory: earliest !== null && earliest <= cutoff,
  };
}

/** `months` consecutive months of spend, oldest first, ending at today's month. */
export function monthlySpendSeries(
  transactions: readonly SummaryTransaction[],
  today: DateString,
  months: number,
): { month: DateString; spendMinor: number; hasHistory: boolean }[] {
  const out: { month: DateString; spendMinor: number; hasHistory: boolean }[] = [];
  for (let monthsBack = months - 1; monthsBack >= 0; monthsBack--) {
    out.push(spendInMonth(transactions, today, monthsBack));
  }
  return out;
}
