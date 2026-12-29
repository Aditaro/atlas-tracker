import { addMonths, daysInMonth, diffDays, endOfMonth, parseDateString, startOfMonth, type DateString } from "@/lib/dates";
import type { Minor } from "@/lib/money";

export type BudgetStatus = {
  /** Spent / budget; may exceed 1. */
  ratio: number;
  remainingMinor: Minor;
  /** Where the month lands at the current pace; equals spent once the month is over. */
  projectedMinor: Minor;
  state: "ok" | "watch" | "over";
};

/**
 * "over" = already past the budget; "watch" = on pace to pass it before the
 * month ends. Pace is only meaningful a few days in, so the first 3 days of the
 * current month never trigger "watch" off a single big purchase.
 */
export function budgetStatus(input: { budgetMinor: Minor; spentMinor: Minor; month: DateString; today: DateString }): BudgetStatus {
  const { budgetMinor, spentMinor, month, today } = input;
  const total = daysInMonth(parseDateString(month).year, parseDateString(month).month);
  const current = startOfMonth(today) === startOfMonth(month);
  const elapsed = current ? diffDays(today, startOfMonth(month)) + 1 : total;
  const projectedMinor = current ? Math.round((spentMinor / elapsed) * total) : spentMinor;
  const state = spentMinor > budgetMinor ? "over" : current && elapsed > 3 && projectedMinor > budgetMinor ? "watch" : "ok";
  return { ratio: budgetMinor > 0 ? spentMinor / budgetMinor : 0, remainingMinor: budgetMinor - spentMinor, projectedMinor, state };
}

/** How the budgets are doing, in a sentence: which are over, or about to be. */
export function budgetFinding(lines: readonly { name: string; state: BudgetStatus["state"] }[]): string {
  const names = (state: BudgetStatus["state"]) => lines.filter((l) => l.state === state).map((l) => l.name);
  const said = (list: string[]) => `${list.length > 3 ? `${list.length} of them` : list.join(", ").replace(/, ([^,]*)$/, " and $1")} ${list.length === 1 ? "is" : "are"}`;
  const over = names("over"), close = names("watch");
  if (over.length) return `${said(over)} over.`;
  return close.length ? `${said(close)} on pace to go over.` : "Nothing is over.";
}

/** Whole months to close the gap at a steady monthly saving; null if it never will, 0 if already there. */
export function monthsToTarget(input: { currentMinor: Minor; targetMinor: Minor; monthlyMinor: Minor }): number | null {
  const gap = input.targetMinor - input.currentMinor;
  if (gap <= 0) return 0;
  if (input.monthlyMinor <= 0) return null;
  return Math.ceil(gap / input.monthlyMinor);
}

export function targetDate(today: DateString, months: number): DateString {
  return endOfMonth(addMonths(startOfMonth(today), months));
}

/** Mean net of the given monthly nets (already limited to complete months); 0 with none. */
export function baselineSaving(monthlyNets: readonly Minor[]): Minor {
  return monthlyNets.length ? Math.round(monthlyNets.reduce((a, b) => a + b, 0) / monthlyNets.length) : 0;
}
