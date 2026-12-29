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

export type SpendGroup = { key: string; name: string; amountMinor: Minor; count: number; /** Of all the groups together, 0 to 1. */ share: number };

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

/** What the months before the last one usually came to, to the nearest whole amount. Null until there are two to go by. */
export function usualMonth(months: readonly { amountMinor: Minor }[]): Minor | null {
  const past = months.slice(0, -1).filter((m) => m.amountMinor > 0);
  return past.length < 2 ? null : Math.round(sumMinor(past.map((m) => m.amountMinor)) / past.length / 100) * 100;
}

const PARTS: [atLeast: number, words: string][] = [[0.9, "nearly all"], [0.65, "most"], [0.53, "more than half"], [0.47, "half"], [0.4, "nearly half"], [0.3, "about a third"], [0.22, "about a quarter"]];
const LACKS: Record<SpendBy, string> = { category: "category", tag: "tag", shop: "shop name" };

/** The chart in a sentence or two: "Rent is half of it. Without rent, eating out leads." */
export function spendFinding(groups: readonly SpendGroup[], by: SpendBy, overlaps = false): string {
  const [top, ...others] = groups;
  if (!top) return "";
  // A category reads as a word inside a sentence; "EMI", a tag and a shop keep the way they are written.
  const inside = (name: string) => (by === "category" ? name.replace(/\b[A-Z](?=[a-z])/g, (c) => c.toLowerCase()) : name);
  const next = others.find((g) => g.key);
  if (!others.length) return top.key ? `All of it is ${inside(top.name)}.` : `None of it has a ${LACKS[by]}.`;
  // Tags can count the same money twice, so a part of the whole would not be true.
  const part = overlaps ? undefined : PARTS.find(([atLeast]) => top.share >= atLeast)?.[1];
  if (!top.key) return `${part ? `${part[0].toUpperCase()}${part.slice(1)} of it` : "The biggest part"} has no ${LACKS[by]}.${next ? ` Of the rest, ${inside(next.name)} leads.` : ""}`;
  if (part) return `${top.name} is ${part} of it.${next ? ` Without ${inside(top.name)}, ${inside(next.name)} leads.` : ""}`;
  return `${top.name} leads${next ? `, then ${inside(next.name)}` : ""}.`;
}
