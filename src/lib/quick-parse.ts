import { addDays, addMonths, dayOfWeek, diffDays, isValidDateString, MONTH_NAMES, parseDateString, shortDate, startOfWeek, WEEKDAY_NAMES, type DateString } from "@/lib/dates";
import { accountMeant, budgetNamed, findDate, MONTH, readMoney, type QuickAccount, type SourceKind } from "@/lib/finance/say";
import { setsInText, volumeInText } from "@/lib/fitness/match";
import type { HabitRowData } from "@/lib/habits-shared";
import { decimalsForCurrency, formatMoney, parseMoneyOrNull } from "@/lib/money";

/**
 * What a line typed into the plus could mean, best guess first, each with the request that saves it and the one
 * that takes it back. Plain rules, worked out on the phone. It only ever suggests: nothing is saved without a tap.
 *
 * BROWSER-PORTABLE.
 */
export type Call = { url: string; method: string; body?: unknown };
export type Meaning = {
  /** The same thing keeps the same key while you go on typing, so a meaning you picked stays picked. */
  key: string;
  kind: "spent" | "received" | "invested" | "workout" | "measure" | "habit" | "task" | "idea" | "note";
  /** Two or three words, for the chip. */
  chip: string;
  /** What Save will do, in full. */
  says: string;
  did: string;
  score: number;
  save: Call;
  /** Null when what was there before isn't known. */
  undo: Call | null;
  /** An account of this kind has to be started first. */
  start?: SourceKind;
};
type Named = { id: string; name: string };
export type QuickContext = {
  today: DateString;
  currency: string;
  accounts: readonly QuickAccount[];
  choices: { investments: readonly Named[]; budgets: readonly Named[] };
  habits: readonly Pick<HabitRowData, "id" | "name" | "unit" | "targetValue" | "value">[];
  measures: readonly { id: string; name: string; unit: string | null; value: number | null }[];
};
export const LONGEST = 4000;

/* ------------------------------------------------------------------ money */

/** The most one entry can be, in minor units. The server says the same, and a phone number is over it. */
const MOST = 1_000_000_000;
const MARKED = /₹|\b(?:rs\.?|inr)\s*\d|\d\s*(?:rs|inr|rupees?|\/-|lakhs?|lacs?|crores?|cr)(?![\p{L}\d])/iu;
const PAID = /^(?:(?:today|yesterday|i)\s+)*(?:spent|paid)\b/i;
const CAME_IN = /^(?:(?:today|yesterday|i)\s+)*(?:got|received|earned)\b|\b(?:salary|stipend|bonus|refund(?:ed)?|cashback|dividend|interest|pay ?check)\b/i;
const INVESTED = /^(?:invest(?:ed)?|sip)\b\s*(?:in|into|to)?\s*/i;
/** A number after one of these names something: "room 302", "at 5", "otp 4821". */
const LABELS = /\b(?:no\.?|number|room|flat|gate|platform|flight|class|chapter|page|step|episode|ep|season|part|day|level|version|pin|otp|code|top)\s*#?$/i;

function money(text: string, ctx: QuickContext, id: string, hints: { task: boolean; ahead: boolean; moved: boolean }): Meaning[] {
  const said = readMoney(text.replace(/^(?:pay|buy)\s+/i, ""), ctx.today, ctx.accounts.map((a) => a.name));
  const amountMinor = parseMoneyOrNull(said.amount ?? "", { decimals: decimalsForCurrency(ctx.currency) });
  if (!said.amount || !amountMinor || amountMinor <= 0 || amountMinor > MOST) return [];
  const marked = MARKED.test(text), paid = PAID.test(text), n = Number(said.amount);
  // Only a number standing by itself can be a label's or a clock's, so look at what is right before it.
  const before = text.slice(0, Math.max(0, text.search(new RegExp(String.raw`(?<![\d.,])${n}(?![\d.,]*\d)`))));
  if (!marked && !paid && (LABELS.test(before.trim()) || (n <= 24 && /\bat\s*$/i.test(before)))) return [];

  const sure = marked || paid || said.source !== null, alone = !said.what;
  const base = hints.moved ? 40 : hints.ahead ? 55 : sure ? 90 : alone ? 60 : hints.task ? (/^(?:buy|pay|order|get|book|renew)\b/i.test(text) ? 78 : 45)
    : n < 10 || (n >= 1900 && n < 2100) || said.what.split(" ").length > 6 ? 45 : 62;
  const comesIn = !paid && CAME_IN.test(`${/^(?:(?:today|yesterday|i)\s+)*(?:got|received|earned)\b/i.exec(text)?.[0] ?? ""} ${said.what}`.trim());
  const amount = formatMoney(amountMinor, { currency: ctx.currency });
  const when = said.date === ctx.today ? "" : `, ${on(said.date, ctx.today)}`, tags = said.tags.map((t) => ` #${t}`).join("");
  const undo: Call = { url: `/api/finance/transactions/${id}`, method: "DELETE" };
  const entry = { id, date: said.date, amountMinor };

  const flow = (kind: "spent" | "received"): Meaning => {
    const spent = kind === "spent", { starting, chosen, label } = accountMeant(ctx.accounts, said.source, spent);
    const budget = spent ? budgetNamed(said.what, ctx.choices.budgets) : undefined;
    const what = said.what ? (spent ? ` on ${said.what}` : `: ${said.what}`) : "";
    return {
      key: kind, kind, chip: spent ? "Spent" : "Received", score: spent === comesIn ? Math.min(base, 60) - 25 : base + (comesIn ? 15 : 0),
      says: `${spent ? "Spend" : "Receive"} ${amount}${what}, ${spent ? "from" : "into"} ${label}${budget && budget.name.toLowerCase() !== said.what.toLowerCase() ? `, counts towards ${budget.name}` : ""}${when}${tags}`,
      did: `${spent ? "Spent" : "Received"} ${amount}${what}`,
      save: { url: "/api/finance/transactions", method: "POST", body: { ...entry, accountId: chosen, kind: spent ? "expense" : "income", payee: said.what || null, categoryId: budget?.id ?? null, tags: said.tags.join(", ") } },
      undo, ...(starting ? { start: starting } : {}),
    };
  };

  const verb = INVESTED.test(said.what), name = said.what.replace(INVESTED, "");
  const own = ctx.choices.investments.filter((i) => ` ${said.what.toLowerCase()} `.includes(` ${i.name.toLowerCase()} `));
  const into: { id?: string; name: string }[] = own.length ? own : !verb ? [] : name ? [{ name }] : ctx.choices.investments.slice(0, 3);
  const invested = into.map((i): Meaning => {
    const { starting, chosen, label } = accountMeant(ctx.accounts, said.source, false);
    return {
      key: `invested:${i.id ?? "new"}`, kind: "invested", chip: `Invested in ${i.name}`, score: verb ? 95 : 91,
      says: `Invest ${amount} in ${i.name}${i.id ? "" : " (new)"}, from ${label}${when}`, did: `Invested ${amount} in ${i.name}`,
      save: { url: "/api/finance/invest", method: "POST", body: { ...entry, accountId: chosen, ...(i.id ? { investmentId: i.id } : { name: i.name }) } }, undo, ...(starting ? { start: starting } : {}),
    };
  });
  return [flow("spent"), flow("received"), ...invested];
}

/* ---------------------------------------------------- measures and habits */

const SAME: Record<string, string> = {
  h: "hour", hr: "hour", hrs: "hour", min: "minute", mins: "minute", kgs: "kg", kilo: "kg", kilos: "kg", lbs: "lb", pound: "lb", pounds: "lb", kms: "km", ltr: "litre", ltrs: "litre", l: "litre", liter: "litre", liters: "litre", pg: "page", pgs: "page",
  slept: "sleep", ran: "run", drank: "drink", wrote: "write", weigh: "weight", weighed: "weight", swam: "swim", ate: "eat",
};
const FILLER = new Set(["i", "my", "the", "a", "an", "for", "of", "to", "is", "was", "did", "do", "have", "had", "done", "finished", "log", "logged", "today"]);
/** When in the day, which only matters if one of yours is called that. */
const TIMES = new Set(["this", "morning", "afternoon", "evening", "night", "tonight", "now", "just", "before", "after", "bed"].map(stem));
/** "Meditated", "meditating" and "meditation" are one word here. */
function stem(word: string) {
  const w = SAME[word] ?? word, end = ["ation", "ating", "ated", "ate", "ing", "ed", "es", "e", "s"].find((e) => w.endsWith(e) && w.length - e.length >= 3);
  const cut = end ? w.slice(0, -end.length) : w;
  return end && /([^aeiouls])\1$/.test(cut) ? cut.slice(0, -1) : cut;
}
const wordsOf = (text: string) => (text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).filter((w) => !FILLER.has(w)).map(stem);
const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
/** Every number on the line, "10k" as 10000 and "79,4" as 79.4. */
const numbersIn = (text: string) => [...text.matchAll(new RegExp(`(${NUMBER.source})\\s*(k(?![\\p{L}]))?`, "giu"))].map((m) => Number(/^\d{1,3},\d{1,2}$/.test(m[1]) ? m[1].replace(",", ".") : m[1].replaceAll(",", "")) * (m[2] ? 1000 : 1));
/** Between two numbers it is one written oddly: a time, a score, a date, sets and reps. */
const ODD = /\d\s*[:/x×-]\s*\d/i;

/** How well a line names something of yours: 1 for its whole name, less for part of it, 0 for a word it doesn't have. */
function fit(typed: readonly string[], name: string, unit: string | null) {
  const units = new Set(wordsOf(unit ?? "")), own = [...new Set(wordsOf(name))].filter((w) => !units.has(w) && w !== "k");
  const mine = [...new Set(typed)].filter((w) => !units.has(w) && w !== "k" && (own.includes(w) || !TIMES.has(w)));
  return mine.length && mine.every((w) => own.includes(w)) ? mine.length / own.length : 0;
}
const amountOf = (n: number, unit: string | null) => `${n.toLocaleString("en-IN", { maximumFractionDigits: 3 })}${unit ? ` ${n === 1 && /[^s]s$/.test(unit) ? unit.slice(0, -1) : unit}` : ""}`;

function yours(text: string, date: DateString, ctx: QuickContext): Meaning[] {
  if (ODD.test(text)) return [];
  const typed = wordsOf(text), numbers = numbersIn(text), n = numbers.length === 1 ? numbers[0] : null;
  if (!typed.length || numbers.length > 1) return [];
  const now = date === ctx.today, when = now ? "today" : on(date, ctx.today), marked = MARKED.test(text);

  const measures = n === null ? [] : ctx.measures.flatMap((m): Meaning[] => {
    const f = fit(typed, m.name, m.unit), url = `/api/metrics/${m.id}/points`;
    // "LeetCode rating: 1500", not "1500 rating".
    const unit = m.unit && m.name.toLowerCase().includes(m.unit.toLowerCase()) ? null : m.unit;
    if (!f) return [];
    const shown = amountOf(n, unit), was = now ? m.value : null;
    return [{
      key: `measure:${m.id}`, kind: "measure", chip: m.name, score: marked ? 30 : 66 + 28 * f,
      says: `${m.name}: ${shown} ${when}${was === null ? "" : `, instead of ${amountOf(was, unit)}`}`, did: `${m.name}: ${shown}`,
      save: { url, method: "POST", body: { points: [{ date, value: n }] } },
      undo: !now ? null : was === null ? { url, method: "DELETE", body: { date } } : { url, method: "POST", body: { points: [{ date, value: was }] } },
    }];
  });

  const habits = ctx.habits.flatMap((h): Meaning[] => {
    const f = fit(typed, h.name, h.unit), counts = h.targetValue > 1 || h.unit !== null;
    if (!f || (n !== null && (n <= 0 || n > 100_000))) return [];
    const entry = { url: "/api/habits/log", method: "POST" }, log = (value: number): Call => ({ ...entry, body: { habitId: h.id, date, value } });
    const meaning = (key: string, value: number, says: string, score: number): Meaning =>
      ({ key: `${key}:${h.id}`, kind: "habit", chip: h.name, says, did: counts ? `${h.name}: ${amountOf(value, h.unit)}` : `${h.name}, done`, score, save: log(value), undo: now ? { ...entry, body: { habitId: h.id, date, value: h.value } } : null });
    const named = marked ? 30 : 65 + 28 * f;
    if (!counts) return [meaning("habit", 1, `Tick off ${h.name} ${when}`, n === null || numbersIn(h.name).includes(n) ? (f < 0.5 ? 47 : named) : 48)];
    if (n === null) return [meaning("habit", h.targetValue, `${h.name}: all ${amountOf(h.targetValue, h.unit)} ${when}`, f < 0.5 ? 47 : named)];
    const of = `of ${amountOf(h.targetValue, h.unit)}`, all = h.value + n;
    return [
      meaning("habit", n, `${h.name}: ${amountOf(n, null)} ${of} ${when}`, named),
      ...(now && h.value > 0 && all <= 100_000 ? [{ ...meaning("more", all, `${h.name}: ${amountOf(n, null)} more, so ${amountOf(all, null)} ${of} today`, named - 1), chip: `${h.name}, ${amountOf(n, null)} more` }] : []),
    ];
  });
  return [...measures, ...habits];
}

/* ---------------------------------------------------------------- workouts */

const MOVE = String.raw`(?:ran|run|jog(?:ged)?|walk(?:ed)?|cycled?|swam|swim|rowed|(?:push|pull|chin|sit)[\s-]?ups?|squats?|burpees?|lunges?|planks?|crunches|skipping)`;
const MOVED = new RegExp(String.raw`\b${MOVE}\s+(?:for\s+)?\d|(?<![\d.,])\d+\s+${MOVE}\b|\b${MOVE}\b.*\d\s*(?:k|kms?|m|miles?|min(?:ute)?s?|laps?|reps?)\b`, "i");

function workout(text: string, date: DateString, today: DateString, id: string): Meaning[] {
  const sets = setsInText(text), moved = MOVED.test(text);
  if (!sets && !moved) return [];
  const line = text.split("\n")[0].slice(0, 80);
  return [{
    key: "workout", kind: "workout", chip: "Workout", score: volumeInText(text) ? 90 : sets ? 80 : 77,
    says: `Log a workout${date === today ? "" : ` ${on(date, today)}`}: ${capital(line)}`, did: `Workout: ${capital(line)}`,
    save: { url: "/api/fitness/log", method: "PUT", body: { id, date, notes: text } }, undo: { url: `/api/fitness/workouts/${id}`, method: "DELETE" },
  }];
}

/* ------------------------------------------------------ tasks, ideas, notes */

const DAY = WEEKDAY_NAMES.join("|"), SHORT_DAY = WEEKDAY_NAMES.map((d) => `${d.slice(0, 3)}(?:${d.slice(3)}|s|rs?|nes)?`).join("|");
const monthOf = (word: string) => MONTH_NAMES.findIndex((m) => m.slice(0, 3).toLowerCase() === word.slice(0, 3).toLowerCase()) + 1;

/** The day a line says something is for, and the line without it. `sure` when it can only be about what is still to come. */
export function dayAhead(text: string, today: DateString): { date: DateString; rest: string; sure: boolean } | null {
  const weekday = (word: string) => addDays(today, ((WEEKDAY_NAMES.findIndex((d) => d.startsWith(word.slice(0, 3).toLowerCase())) - dayOfWeek(today) + 6) % 7) + 1);
  const dated = (day: string, month: string) => {
    const { year } = parseDateString(today), at = (y: number) => `${y}-${String(monthOf(month)).padStart(2, "0")}-${day.padStart(2, "0")}`;
    const date = [at(year), at(year + 1)].find((d) => isValidDateString(d) && d >= today);
    // Most of a year away is a day just gone, not a plan.
    return date && diffDays(date, today) <= 300 ? date : null;
  };
  const rules: [RegExp, (m: RegExpExecArray) => DateString | null, boolean][] = [
    [/\b(?:the\s+)?day\s+after\s+tomorrow\b/i, () => addDays(today, 2), true],
    [/\b(?:by\s+|for\s+)?(?:tomorrow|tmrw|tmr)\b/i, () => addDays(today, 1), true],
    [/\bin\s+(a|\d{1,3})\s+(day|week|month)s?\b/i, (m) => { const n = Number(m[1]) || 1; return /month/i.test(m[2]) ? addMonths(today, n) : addDays(today, /week/i.test(m[2]) ? n * 7 : n); }, true],
    [/\bnext\s+(week|month)\b/i, (m) => (/week/i.test(m[1]) ? addDays(today, 7) : addMonths(today, 1)), true],
    [new RegExp(String.raw`\bnext\s+(${SHORT_DAY})\b`, "i"), (m) => { const d = weekday(m[1]); return startOfWeek(d) === startOfWeek(today) ? addDays(d, 7) : d; }, true],
    [new RegExp(String.raw`\b(?:by|this|coming)\s+(${SHORT_DAY})\b`, "i"), (m) => weekday(m[1]), true],
    [new RegExp(String.raw`\bon\s+(${SHORT_DAY})\b`, "i"), (m) => weekday(m[1]), false],
    [new RegExp(String.raw`(?<=\S\s+)(${DAY})(?=\s*$|\s+(?:at\s+)?\d)`, "i"), (m) => weekday(m[1]), false],
    [new RegExp(String.raw`\b(?:on\s+|by\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?${MONTH}\b`, "i"), (m) => dated(m[1], m[2]), false],
    [new RegExp(String.raw`\b(?:on\s+|by\s+)?${MONTH}\s+(\d{1,2})(?:st|nd|rd|th)?(?![\d:.]|\s*(?:am|pm)\b)`, "i"), (m) => dated(m[2], m[1]), false],
    [/\b(?:by\s+)?today\b/i, () => today, false],
  ];
  for (const [pattern, read, sure] of rules) {
    const m = pattern.exec(text), date = m && read(m);
    if (m && date) return { date, sure, rest: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim().replace(/\s+(?:on|by|at|for)$/i, "") };
  }
  return null;
}

const TODO = /^(?:(?:please|i\s+)?(?:need|have|want|got)\s+to\s+|must\s+|remember\s+to\s+|remind\s+me\s+to\s+)?(?:call|ring|phone|email|mail|message|text|whatsapp|ask|tell|book|buy|order|pay|renew|return|send|submit|finish|fix|clean|get|pick\s+up|drop|bring|take|meet|visit|schedule|cancel|check|write|prepare|plan|reply|print|collect|update|apply|register|sign|wash|change|replace|find|install|download|upload|cook|file|transfer|remind|remember|remove|move|make)\s+\S/i;
const AS_TASK = /^(?:task|to-?do)\b\s*:?\s+/i, AS_IDEA = /^idea\b\s*(?::|for\b)?\s+/i, AS_NOTE = /^note\b\s*(?::|to\s+self\b:?)?\s+/i;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clip = (s: string) => { const line = s.split("\n")[0]; return line.length > 80 || line !== s ? `${line.slice(0, 80).trimEnd()}…` : line; };

function words(text: string, day: ReturnType<typeof dayAhead>, today: DateString, id: string): Meaning[] {
  const long = text.includes("\n") || text.length > 90, count = text.split(/\s+/).length;
  // A task's name is one line, so a long one keeps the rest as its note.
  const bare = text.replace(AS_TASK, ""), planned = !long && day ? (dayAhead(bare, today)?.rest || bare) : bare, title = capital(planned), date = !long && day ? day.date : today;
  const idea = capital(text.replace(AS_IDEA, "")), note = capital(text.replace(AS_NOTE, ""));
  return [
    { key: "task", kind: "task", chip: "Task", score: AS_TASK.test(text) ? 99 : long ? 40 : day && (day.sure || (day.date > today && TODO.test(text))) ? 82 : TODO.test(text) ? 75 : day && day.date > today ? 60 : count <= 3 ? 50 : 46,
      says: `Add a task for ${on(date, today).replace(/^on /, "")}: ${clip(title)}`, did: `Task for ${on(date, today).replace(/^on /, "")}: ${clip(title)}`,
      save: { url: "/api/tasks", method: "POST", body: { id, title: title.split("\n")[0].slice(0, 200), notes: title.length > 200 || title.includes("\n") ? title.slice(0, 2000) : null, scheduledFor: date } }, undo: { url: `/api/tasks/${id}`, method: "DELETE" } },
    { key: "note", kind: "note", chip: "Note", score: AS_NOTE.test(text) ? 99 : long || count >= 14 ? 65 : 48,
      says: `Keep a note: ${clip(note)}`, did: `Note: ${clip(note)}`,
      save: { url: "/api/notes", method: "POST", body: { id, title: note.split("\n")[0].slice(0, 160), bodyMd: note } }, undo: { url: `/api/notes/${id}`, method: "DELETE" } },
    { key: "idea", kind: "idea", chip: "Idea", score: AS_IDEA.test(text) ? 99 : /^(?:what if|maybe|how about)\b|\bapp\s+(?:that|for|to)\b/i.test(text) ? 70 : 44,
      says: `Keep an idea: ${clip(idea)}`, did: `Idea: ${clip(idea)}`,
      save: { url: "/api/ideas", method: "POST", body: { id, title: idea.split("\n")[0].slice(0, 200), body: idea.length > 200 || idea.includes("\n") ? idea : null } }, undo: { url: `/api/ideas/${id}`, method: "DELETE" } },
  ];
}

/** "today", "tomorrow", "on Fri 1 Jan". */
export function on(date: DateString, today: DateString): string {
  const away = diffDays(date, today);
  return away === 0 ? "today" : away === 1 ? "tomorrow" : away === -1 ? "yesterday" : `on ${capital(WEEKDAY_NAMES[dayOfWeek(date)].slice(0, 3))} ${shortDate(date, { relativeTo: today })}`;
}

/* --------------------------------------------------------------------- all */

/** Everything a line could mean, best first. `id` names whatever gets made, so sending it twice makes it once. */
export function readQuick(typed: string, ctx: QuickContext, id: string): Meaning[] {
  const text = typed.trim().slice(0, LONGEST);
  if (!text) return [];
  const plain = !text.includes("\n") && text.length <= 200;
  const day = plain ? dayAhead(text, ctx.today) : null, ahead = day !== null && day.sure;
  // What already happened, on the day it says; "on friday" is the last one here and the next one for a task.
  const past = plain ? findDate(text, ctx.today) : null, date = past?.date ?? ctx.today, done = past ? past.rest.replace(/\s+/g, " ").trim() : text;
  // Nothing to come has been measured, lifted or ticked yet.
  const exercise = ahead ? [] : workout(done || text, date, ctx.today, id);
  const own = plain && !ahead ? yours(done, date, ctx) : [];
  const spent = plain ? money(text, ctx, id, { task: AS_TASK.test(text) || TODO.test(text), ahead, moved: exercise.length > 0 }) : [];
  // Something named as a plan, an idea or a note is that first, whatever numbers are in it.
  return [...own, ...exercise, ...spent, ...words(text, day, ctx.today, id)].sort((a, b) => b.score - a.score);
}
