import { normalisePayee } from "@/lib/finance/import-categories";
import { addMonths, endOfMonth, isValidDateString, minDate, startOfMonth, type DateString } from "@/lib/dates";
import { sumMinor, type Minor } from "@/lib/money";

/** One thing you spent on. The amount is positive here: transfers, income and investments never reach this file. */
export type Spend = { id: string; date: DateString; amountMinor: Minor; categoryId: string | null; categoryName: string | null; payee: string | null; tags: string[] };

export const SPEND_BY = { category: "Category", tag: "Tag", shop: "Shop" } as const;
export type SpendBy = keyof typeof SPEND_BY;

/** A month ("2026-08"), or the last few including this one. Anything unreadable, or in the future, means this month. */
export function spendRange(when: string | undefined, today: DateString): { when: string; from: DateString | null; to: DateString } {
  const month = startOfMonth(today);
  if (when === "all") return { when, from: null, to: today };
  if (when === "3m" || when === "12m") return { when, from: addMonths(month, when === "3m" ? -2 : -11), to: today };
  const asked = `${when}-01`;
  const start = /^\d{4}-\d{2}$/.test(when ?? "") && isValidDateString(asked) ? minDate(asked, month) : month;
  return { when: start.slice(0, 7), from: start, to: minDate(endOfMonth(start), today) };
}

/** What a purchase counts under. "" is the pile with no category, tag or shop. */
export function spendKeys(s: Spend, by: SpendBy): string[] {
  if (by === "category") return [s.categoryId ?? ""];
  if (by === "shop") return [normalisePayee(s.payee ?? "")];
  return s.tags.length ? s.tags : [""];
}

export type SpendGroup = { key: string; name: string; amountMinor: Minor; count: number; /** Of all the groups together, 0 to 1: the same as its slice of the pie. */ share: number };

const NONE: Record<SpendBy, string> = { category: "No category", tag: "No tag", shop: "No name" };

/**
 * Biggest first. A purchase with two tags counts in full under both, so each figure is true on its own
 * but tags can add up to more than was spent; `overlaps` says when they do.
 */
export function groupSpending(rows: readonly Spend[], by: SpendBy): { groups: SpendGroup[]; totalMinor: Minor; overlaps: boolean } {
  const totalMinor = sumMinor(rows.map((r) => r.amountMinor));
  const groups = new Map<string, SpendGroup>();
  for (const row of rows) for (const key of spendKeys(row, by)) {
    const g = groups.get(key) ?? { key, name: (key && (by === "category" ? row.categoryName : by === "shop" ? row.payee?.trim() : key)) || NONE[by], amountMinor: 0, count: 0, share: 0 };
    g.amountMinor = sumMinor([g.amountMinor, row.amountMinor]);
    g.count += 1;
    groups.set(key, g);
  }
  const allMinor = sumMinor([...groups.values()].map((g) => g.amountMinor));
  return {
    groups: [...groups.values()].map((g) => ({ ...g, share: allMinor ? g.amountMinor / allMinor : 0 })).sort((a, b) => b.amountMinor - a.amountMinor || a.name.localeCompare(b.name)),
    totalMinor,
    overlaps: by === "tag" && rows.some((r) => r.tags.length > 1),
  };
}

const CHART_MONTHS = [5, 4, 3, 2, 1, 0];

/** The earliest day the page needs: its own range, and every month in the chart beside it. */
export function spendSince({ from, to }: { from: DateString | null; to: DateString }): DateString | null {
  return from && minDate(from, addMonths(startOfMonth(to), -CHART_MONTHS[0]));
}

/** Spending in each of the six months up to `last`, oldest first. */
export function monthlySpending(rows: readonly Spend[], last: DateString): { month: DateString; amountMinor: Minor }[] {
  return CHART_MONTHS.map((back) => {
    const month = addMonths(startOfMonth(last), -back);
    return { month, amountMinor: sumMinor(rows.filter((r) => r.date.slice(0, 7) === month.slice(0, 7)).map((r) => r.amountMinor)) };
  });
}

/** Slices as [start, length] out of 100, with a small gap between them that never swallows a thin slice. */
export function pieSlices(amounts: readonly number[], gap = 0.6): { start: number; length: number }[] {
  const total = amounts.reduce((a, b) => a + b, 0);
  let at = 0;
  return amounts.map((amount) => {
    const full = total ? (amount / total) * 100 : 0, start = at;
    at += full;
    return { start, length: amounts.length > 1 ? Math.max(full - gap, Math.min(full, 0.3)) : full };
  });
}
