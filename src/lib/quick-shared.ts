import { z } from "zod";
import { MODULES, type ModuleKey } from "@/config/modules";
import { shortDate, type DateString } from "@/lib/dates";
import { REGULAR, type RegularKind } from "@/lib/finance/bills";
import type { HabitRowData } from "@/lib/habits-shared";
import { formatMoney } from "@/lib/money";
import type { Call } from "@/lib/quick-parse";
import { clock } from "@/lib/reminders";

/** The parts of the sheet behind the plus, in the order they start out. */
export const QUICK_PARTS = { habits: "Habits", challenges: "Challenges", tasks: "Tasks", goals: "Goals", measures: "Measures", macros: "Food totals", money: "Money" } as const;
export type QuickPart = keyof typeof QUICK_PARTS;
const PARTS = Object.keys(QUICK_PARTS) as QuickPart[];

/** Your order first, then anything it doesn't mention, so a part added in an update still shows up. */
export function partOrder(saved: readonly string[]): QuickPart[] {
  const known = saved.filter((k): k is QuickPart => k in QUICK_PARTS);
  return [...new Set([...known, ...PARTS])];
}

/** `list` with `key` one place up or down, counting only the parts in `among`: the others aren't on screen. */
export function movePart(list: readonly QuickPart[], key: QuickPart, by: -1 | 1, among: readonly QuickPart[]): QuickPart[] {
  const other = among[among.indexOf(key) + by];
  return other ? list.map((k) => (k === key ? other : k === other ? key : k)) : [...list];
}

export const quickSettingsSchema = z.object({
  hidden: z.array(z.string().regex(/^[a-z]+(:[0-9a-f-]{36})?$/)).max(500),
  order: z.array(z.enum(PARTS)).max(PARTS.length),
  links: z.array(z.enum(Object.keys(MODULES) as ModuleKey[])).max(Object.keys(MODULES).length),
}).partial();
export type QuickSettings = z.infer<typeof quickSettingsSchema>;

/** Something bought again and again, for the same amount. */
export type Repeat = { payee: string; categoryId: string | null; accountId: string; amountMinor: number; times: number };
/** When something usually comes up today: the time of its reminder, or for a habit when you tend to log it. */
export type Times = Record<string, { at: string; reminder: boolean }>;
export type NextItem = {
  key: string; part: QuickPart; title: string;
  /** Why now, in a few words. */
  why: string;
  button: string;
} & ({ did: string; save: Call; undo: Call } | { /** A number is needed first, so this goes in the box. */ fill: string });

type Open = {
  today: DateString; now: string; currency: string; times: Times; repeat: Repeat | null; hidden: readonly string[];
  habits: readonly HabitRowData[];
  tasks: readonly { id: string; title: string; scheduledFor: DateString; priority: string }[];
  measures: readonly { id: string; name: string; value: number | null }[];
  regular: readonly { id: string; name: string; kind: RegularKind; amountMinor: number; inDays: number; dueOn: DateString }[];
};
const later = (time: string, minutes: number) => { const [h, m] = time.split(":").map(Number), all = Math.min(1439, h * 60 + m + minutes); return `${String(Math.floor(all / 60)).padStart(2, "0")}:${String(all % 60).padStart(2, "0")}`; };

/**
 * Up to three things worth doing now, one tap each. First what its time has come for, earliest first, then the
 * longest streaks not yet kept today, then the rest. Something you buy all the time takes the last place.
 */
export function nextUp(d: Open, id: string): NextItem[] {
  const hidden = new Set(d.hidden), soon = later(d.now, 60);
  const found: { item: NextItem; at: string | null; streak: number; rest: number }[] = [];
  const add = (thing: string, item: NextItem, streak: number, rest: number) => {
    // A time still hours away is no reason yet.
    const t = d.times[thing], at = t && t.at <= soon ? t.at : null;
    found.push({ item: at && (t.reminder || !streak) ? { ...item, why: t.reminder ? `Reminder at ${clock(at)}` : `Usually by ${clock(at)}` } : item, at, streak, rest });
  };
  for (const h of d.habits) {
    if (!h.due || h.resting || h.progress >= 1 || hidden.has(`habit:${h.id}`)) continue;
    const log = (value: number): Call => ({ url: "/api/habits/log", method: "POST", body: { habitId: h.id, date: d.today, value } });
    const streak = h.currentStreak > 1 ? h.currentStreak : 0, counts = h.targetValue > 1;
    add(h.id, {
      key: `habit:${h.id}`, part: "habits", title: h.name, why: streak ? `${streak} ${h.streakUnit} streak` : h.cue || "Open today",
      button: counts ? `All ${h.targetValue.toLocaleString("en-IN")}` : "Done", did: `${h.name}, done`, save: log(h.targetValue), undo: log(h.value),
    }, streak, 3);
  }
  if (!hidden.has("tasks")) for (const t of d.tasks) {
    const url = `/api/tasks/${t.id}/complete`, late = t.scheduledFor < d.today, pressing = t.priority === "urgent" || t.priority === "high";
    add(t.id, { key: `task:${t.id}`, part: "tasks", title: t.title, why: late ? `Late, was for ${shortDate(t.scheduledFor, { relativeTo: d.today })}` : pressing ? "Marked important" : "For today", button: "Done", did: `Done: ${t.title}`, save: { url, method: "POST" }, undo: { url: `${url}?undo=1`, method: "POST" } }, 0, pressing ? 0 : 2);
  }
  if (!hidden.has("money")) for (const r of d.regular) {
    if (r.inDays > 0) continue;
    const url = `/api/finance/bills/${r.id}/pay`, { done, past } = REGULAR[r.kind];
    add(r.id, { key: `regular:${r.id}`, part: "money", title: `${r.name}, ${formatMoney(r.amountMinor, { currency: d.currency })}`, why: r.inDays ? `Was due ${shortDate(r.dueOn, { relativeTo: d.today })}` : "Due today", button: done, did: `${past}: ${r.name}`, save: { url, method: "POST", body: { dueOn: r.dueOn, amountMinor: r.amountMinor } }, undo: { url, method: "DELETE", body: { dueOn: r.dueOn } } }, 0, 1);
  }
  // A measure only comes up when you asked to be reminded of it.
  for (const m of d.measures) if (m.value === null && d.times[m.id] && !hidden.has(`metric:${m.id}`)) add(m.id, { key: `measure:${m.id}`, part: "measures", title: m.name, why: "Not read today", button: "Fill in", fill: `${m.name} ` }, 0, 3);

  const rank = (f: (typeof found)[number]) => (f.at ? 0 : f.streak ? 1 : 2);
  const list = found.sort((a, b) => rank(a) - rank(b) || (a.at && b.at ? a.at.localeCompare(b.at) : 0) || b.streak - a.streak || a.rest - b.rest).map((f) => f.item);
  if (!d.repeat || hidden.has("money")) return list.slice(0, 3);
  const { times, payee, ...again } = d.repeat, amount = formatMoney(again.amountMinor, { currency: d.currency });
  return [...list.slice(0, 2), {
    key: "repeat", part: "money", title: `${payee}, ${amount}`, why: `Same as last time, ${times} in a month`, button: "Log again", did: `Spent ${amount} on ${payee}`,
    save: { url: "/api/finance/transactions", method: "POST", body: { ...again, id, kind: "expense", payee, date: d.today, tags: "" } }, undo: { url: `/api/finance/transactions/${id}`, method: "DELETE" },
  }];
}

/** "2 of 6 left", or that it's all done. */
export const leftOf = (left: number, all: number) => (left ? `${left} of ${all} left` : "All done");
