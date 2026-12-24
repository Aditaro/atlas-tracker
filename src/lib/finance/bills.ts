import { z } from "zod";
import { addMonths, daysInMonth, diffDays, isValidDateString, parseDateString, startOfMonth, type DateString } from "@/lib/dates";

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

export const billSchema = z
  .object({
    id: z.string().uuid().optional(),
    accountId: z.string().uuid(),
    categoryId: z.string().uuid().nullable().default(null),
    name: z.string().trim().min(1).max(100),
    kind: z.enum(["bill", "subscription", "sip", "salary"]).default("bill"),
    investmentId: z.string().uuid().nullable().default(null),
    amountMinor: z.number().int().positive().max(2_000_000_000),
    cadence: z.enum(["monthly", "yearly"]),
    dayOfMonth: z.number().int().min(1).max(31),
    monthOfYear: z.number().int().min(1).max(12).nullable().default(null),
  })
  .refine((v) => v.kind === "sip" || v.investmentId === null, { message: "Only a SIP adds to an investment", path: ["investmentId"] })
  .refine((v) => (v.cadence === "yearly") === (v.monthOfYear !== null), { message: "Yearly bills need a month; monthly ones don't", path: ["monthOfYear"] })
  .refine((v) => v.cadence === "monthly" || v.dayOfMonth <= daysInMonth(2024, v.monthOfYear!), { message: "That month doesn't have that many days", path: ["dayOfMonth"] });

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

export const investmentSchema = z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(100), kind: z.enum(["sip", "stock", "fund", "deposit", "other"]) });
export const entrySchema = z.object({
  id: z.string().uuid().optional(),
  date: z.string().refine((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)),
  kind: z.enum(["contribution", "valuation"]),
  amountMinor: z.number().int().min(-2_000_000_000).max(2_000_000_000),
  note: z.string().trim().max(200).nullable().default(null),
}).refine((v) => (v.kind === "contribution" ? v.amountMinor !== 0 : v.amountMinor >= 0), { message: "A contribution can't be zero; a value can't be negative", path: ["amountMinor"] });

type Going = { amountMinor: number; cadence: string; kind: string; categoryId: string | null };
/** Where paying it will count: its own category, or "Subscriptions" for a subscription without one. */
const countsIn = (g: Going, budget: { id: string; name: string }) => (g.categoryId ? g.categoryId === budget.id : g.kind === "subscription" && budget.name.toLowerCase() === "subscriptions");

/** A month as planned. A budget and the payments that count towards it are the same money, so only the rest of the budget is added. */
export function monthlyPlan(p: { salary: number; sips: number; wish: number; going: readonly Going[]; budgets: readonly { id: string; name: string; amountMinor: number }[] }) {
  const setAside = p.budgets.reduce((s, b) => s + Math.max(0, b.amountMinor - monthlyCost(p.going.filter((g) => countsIn(g, b)))), 0);
  return { salary: p.salary, setAside, free: p.salary - p.sips - monthlyCost(p.going) - p.wish - setAside };
}

/** "I put money in": out of the account and into the investment, as one thing. A name starts a new investment, or finds the one you have. */
export const investSchema = z.object({
  id: z.string().uuid(),
  date: z.string().refine(isValidDateString, "Use a real date"),
  amountMinor: z.number().int().positive().max(1_000_000_000),
  accountId: z.string().uuid(),
  investmentId: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100).optional(),
}).refine((v) => Boolean(v.investmentId) !== Boolean(v.name), { message: "Say which investment", path: ["name"] });

/** All your investments as one. One with no value recorded counts as worth what you put in. */
export function portfolio(list: readonly { invested: number; value: number | null }[]) {
  const invested = list.reduce((s, i) => s + i.invested, 0);
  if (!list.some((i) => i.value !== null)) return { invested, value: null, gain: null, gainPct: null };
  const value = list.reduce((s, i) => s + (i.value ?? i.invested), 0);
  return { invested, value, gain: value - invested, gainPct: invested > 0 ? Math.round(((value - invested) / invested) * 1000) / 10 : null };
}

/**
 * Invested = sum of contributions; value = the last one you recorded plus what went in after it, because money
 * added since is neither a gain nor a loss. Gain only when both exist.
 */
export function investmentSummary(entries: readonly { date: DateString; kind: string; amountMinor: number }[]) {
  const invested = entries.filter((e) => e.kind === "contribution").reduce((s, e) => s + e.amountMinor, 0);
  const latest = [...entries].filter((e) => e.kind === "valuation").sort((a, b) => b.date.localeCompare(a.date))[0];
  const value = latest ? entries.filter((e) => e.kind === "contribution" && e.date > latest.date).reduce((s, e) => s + e.amountMinor, latest.amountMinor) : null;
  return { invested, value, valueDate: latest?.date ?? null, gain: value === null ? null : value - invested, gainPct: value !== null && invested > 0 ? Math.round(((value - invested) / invested) * 1000) / 10 : null };
}
