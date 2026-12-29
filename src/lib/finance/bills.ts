import { addMonths, daysInMonth, diffDays, endOfMonth, parseDateString, startOfMonth, type DateString } from "@/lib/dates";

/** How early something can be marked as done. Payday does move forward for weekends and holidays. */
export const EARLY_DAYS = 10;

/** Everything that comes round again. Only a salary comes in. */
export const REGULAR = {
  salary: { label: "Salary", done: "Got it", past: "Received", hint: "Salary, stipend, rent you collect" },
  subscription: { label: "Subscription", done: "Mark paid", past: "Paid", hint: "Netflix, Spotify, gym" },
  bill: { label: "Bill", done: "Mark paid", past: "Paid", hint: "Rent, electricity, insurance" },
  sip: { label: "SIP", done: "Mark invested", past: "Invested", hint: "Index fund, PPF, recurring deposit" },
} as const;
export type RegularKind = keyof typeof REGULAR;

const pad = (n: number) => String(n).padStart(2, "0");
/** A day-of-month clamps to the month's last day (the 31st becomes Feb 28/29), so every month has a due date. */
function dueIn(year: number, month: number, day: number): DateString {
  return `${year}-${pad(month)}-${pad(Math.min(day, daysInMonth(year, month)))}`;
}

type BillRule = { cadence: "monthly" | "yearly"; dayOfMonth: number; monthOfYear: number | null };

/** Every due date from `from` through `to`, inclusive, oldest first. */
export function dueDates(rule: BillRule, from: DateString, to: DateString): DateString[] {
  const out: DateString[] = [];
  let cursor = startOfMonth(from);
  while (cursor <= to) {
    const { year, month } = parseDateString(cursor);
    if (rule.cadence === "monthly" || rule.monthOfYear === month) {
      const d = dueIn(year, month, rule.dayOfMonth);
      if (d >= from && d <= to) out.push(d);
    }
    cursor = addMonths(cursor, 1);
  }
  return out;
}

type BillStatus = { dueOn: DateString; state: "overdue" | "due" | "upcoming"; inDays: number };

/**
 * The bill's next obligation: the oldest unpaid due date within the last 60 days
 * (so a missed one is still flagged), else the next future one. Older unpaid
 * cycles are treated as written off rather than nagging forever.
 */
export function billStatus(rule: BillRule, paid: ReadonlySet<DateString>, today: DateString, createdOn: DateString): BillStatus {
  const lookBack = diffDays(today, createdOn) > 60 ? addMonths(today, -2) : createdOn;
  const missed = dueDates(rule, lookBack, today).find((d) => !paid.has(d));
  const dueOn = missed ?? dueDates(rule, today, addMonths(today, 13)).find((d) => !paid.has(d))!;
  const inDays = diffDays(dueOn, today);
  return { dueOn, inDays, state: inDays < 0 ? "overdue" : inDays === 0 ? "due" : "upcoming" };
}

/** What these come to per month, with yearly ones spread over twelve months. */
export function monthlyCost(bills: readonly { amountMinor: number; cadence: string }[]): number {
  return Math.round(bills.reduce((s, b) => s + (b.cadence === "yearly" ? b.amountMinor / 12 : b.amountMinor), 0));
}

type Going = { amountMinor: number; cadence: string; kind: string; categoryId: string | null };
/** Where paying it will count: its own category, or "Subscriptions" for a subscription without one. */
const countsIn = (g: Going, budget: { id: string; name: string }) => (g.categoryId ? g.categoryId === budget.id : g.kind === "subscription" && budget.name.toLowerCase() === "subscriptions");

/** A month as planned. A budget and the payments that count towards it are the same money, so only the rest of the budget is added. */
export function monthlyPlan(p: { salary: number; sips: number; wish: number; going: readonly Going[]; budgets: readonly { id: string; name: string; amountMinor: number }[] }) {
  const setAside = p.budgets.reduce((s, b) => s + Math.max(0, b.amountMinor - monthlyCost(p.going.filter((g) => countsIn(g, b)))), 0);
  return { salary: p.salary, setAside, free: p.salary - p.sips - monthlyCost(p.going) - p.wish - setAside };
}

/** All your investments as one. One with no value recorded counts as worth what you put in. */
export function portfolio(list: readonly { invested: number; value: number | null }[]) {
  const invested = list.reduce((s, i) => s + i.invested, 0);
  if (!list.some((i) => i.value !== null)) return { invested, value: null, gain: null, gainPct: null };
  const value = list.reduce((s, i) => s + (i.value ?? i.invested), 0);
  return { invested, value, gain: value - invested, gainPct: invested > 0 ? Math.round(((value - invested) / invested) * 1000) / 10 : null };
}

type Entry = { date: DateString; kind: string; amountMinor: number; /** Settles two on the same day. */ createdAt?: Date };
const later = (a: Entry, b: Entry) => a.date.localeCompare(b.date) || (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);

/** What it was all worth, and what had gone in, at the end of each month since the first entry. The last one is today. */
export function growth(lists: readonly (readonly Entry[])[], today: DateString, most = 24): { date: DateString; invested: number; worth: number }[] {
  const first = lists.flat().reduce<DateString | null>((min, e) => (min === null || e.date < min ? e.date : min), null);
  if (!first || first > today) return [];
  const ends: DateString[] = [];
  for (let month = startOfMonth(today); ends.length < most && (ends.length === 0 || endOfMonth(month) >= first); month = addMonths(month, -1)) ends.unshift(ends.length ? endOfMonth(month) : today);
  return ends.map((date) => {
    const then = portfolio(lists.map((entries) => investmentSummary(entries.filter((e) => e.date <= date))));
    return { date, invested: then.invested, worth: then.value ?? then.invested };
  });
}

/**
 * Invested = sum of contributions; value = the last one you recorded plus what went in after it, because money
 * added since is neither a gain nor a loss. Gain only when both exist.
 */
export function investmentSummary(entries: readonly Entry[]) {
  const invested = entries.filter((e) => e.kind === "contribution").reduce((s, e) => s + e.amountMinor, 0);
  const latest = [...entries].filter((e) => e.kind === "valuation").sort((a, b) => later(b, a))[0];
  const value = latest ? entries.filter((e) => e.kind === "contribution" && later(e, latest) > 0).reduce((s, e) => s + e.amountMinor, latest.amountMinor) : null;
  return { invested, value, valueDate: latest?.date ?? null, gain: value === null ? null : value - invested, gainPct: value !== null && invested > 0 ? Math.round(((value - invested) / invested) * 1000) / 10 : null };
}
