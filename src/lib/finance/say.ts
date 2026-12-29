import { addDays, addMonths, dayOfWeek, diffDays, isValidDateString, MONTH_NAMES, parseDateString, WEEKDAY_NAMES, type DateString } from "@/lib/dates";
import type { AccountType } from "@/lib/finance/shared";

export type SourceKind = "bank" | "card" | "cash";
/** Where you said it came from: a kind ("card"), one of your accounts by a word in its name ("hdfc"), or both. */
export type Source = { kind: SourceKind | null; word: string | null };
export type Said = { /** Plain digits: "975", or "1500" from "1.5k". */ amount: string | null; what: string; source: Source | null; tags: string[]; date: DateString };

const END = String.raw`[.,;!?)]*(?=\s|$)`;
const KIND = String.raw`(salary|bank|upi|credit\s*card|debit\s*card|card|cash)`;
const DIRECT = new RegExp(String.raw`(?:\b(?:from|with|by|on|in|via|using|into|to)\s+(?:my\s+|the\s+)?${KIND}|(?<=\d\s+)(card|cash|upi)(?=\s*$))(?:\s+(?:account|a\/c))?${END}`, "i");
const NAMED = new RegExp(String.raw`\b(?:from|with|via|using|into)\s+(?:my\s+|the\s+)?(?!gift\b)([\p{L}\p{M}]+)\s+${KIND}(?:\s+account)?${END}`, "iu");

const PREFIX = String.raw`(₹|rs\.?|inr|rupees?)`;
const AMOUNT = new RegExp(String.raw`(^|\s|(?=₹))${PREFIX}?\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(k|lakhs?|lacs?|crores?|cr)|(l))?\s*(rupees?|rs|inr|\/-)?${END}`, "gi");
const TIMES: Record<string, number> = { k: 1e3, l: 1e5, c: 1e7 };
export const MONTH = String.raw`(${MONTH_NAMES.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join("|")}|sept)`;
/** What follows a number that is a quantity, a time or a day, not money. */
const COUNTED = new RegExp(String.raw`^\s*(?:kgs?|g|gms?|grams?|mg|ml|l|ltrs?|lit(?:er|re)s?|kms?|cm|m|mm|ft|pcs?|pieces?|pack(?:et)?s?|dozen|x|am|pm|hrs?|hours?|min(?:ute)?s?|days?|weeks?|months?|years?|yrs?|nights?|%)\b`, "i");
/** The same for a small number only: "3 friends" and "12 december" count, "800 friends" and "15000 december" are money. */
const COUNTED_IF_SMALL = new RegExp(String.raw`^\s*(?:people|persons?|friends|${MONTH})\b`, "i");
const LINK = /^\s*(?:$|(?:for|on|from|to|at|with|by|in|via|using|and|towards)\b)/i;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The words of your account names worth listening for. */
const heard = (names: readonly string[]) => [...new Set(names.flatMap((n) => n.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u)))].filter((w) => w.length > 2 && !/^(?:salary|bank|upi|credit|debit|card|cash|account|savings|current|the|and)$/.test(w));
const kindOf = (word: string): SourceKind => (/^cash$/i.test(word) ? "cash" : /^(?:credit|card)/i.test(word) ? "card" : "bank");

function findSource(text: string, names: readonly string[]): { source: Source; match: RegExpExecArray } | null {
  const words = heard(names);
  if (words.length) {
    const own = new RegExp(String.raw`\b(?:from|with|by|on|in|via|using|into|to)\s+(?:my\s+|the\s+)?(${words.map(escape).join("|")})(?:\s+${KIND})?(?:\s+account)?${END}`, "iu").exec(text);
    if (own) return { source: { kind: own[2] ? kindOf(own[2]) : null, word: own[1].toLowerCase() }, match: own };
  }
  const direct = DIRECT.exec(text);
  if (direct) return { source: { kind: kindOf(direct[1] ?? direct[2]), word: null }, match: direct };
  const named = NAMED.exec(text);
  return named ? { source: { kind: kindOf(named[2]), word: named[1].toLowerCase() }, match: named } : null;
}

const cut = (text: string, m: RegExpExecArray | RegExpMatchArray) => `${text.slice(0, m.index)} ${text.slice(m.index! + m[0].length)}`;

/** The line without where it came from, for when you pick that with a tap instead. */
export function withoutSource(text: string, names: readonly string[] = []) {
  const found = findSource(text, names);
  return found ? cut(text, found.match).replace(/\s+/g, " ").trim() : text;
}

/** The day it names, if it was in the last two months; a date still to come is what it was for, not when you paid. */
export function findDate(text: string, today: DateString): { date: DateString; rest: string } | null {
  const rules: [RegExp, (m: RegExpExecArray) => DateString | null][] = [
    [/\bday\s+before\s+yesterday\b/i, () => addDays(today, -2)],
    [/\byesterday\b/i, () => addDays(today, -1)],
    [/\btoday\b/i, () => today],
    [/\b(\d{1,2})\s+days?\s+ago\b/i, (m) => addDays(today, -Number(m[1]))],
    [new RegExp(String.raw`\b(on|last)\s+(${WEEKDAY_NAMES.join("|")})\b`, "i"), (m) => {
      const back = (dayOfWeek(today) - WEEKDAY_NAMES.findIndex((d) => d.toLowerCase() === m[2].toLowerCase()) + 7) % 7;
      return addDays(today, -(back || (/last/i.test(m[1]) ? 7 : 0)));
    }],
    [new RegExp(String.raw`\bon\s+(\d{1,2})(?:st|nd|rd|th)?\s+${MONTH}\b`, "i"), (m) => {
      const month = MONTH_NAMES.findIndex((n) => n.slice(0, 3).toLowerCase() === m[2].slice(0, 3).toLowerCase()) + 1, { year } = parseDateString(today);
      const days = [year, year - 1].map((y) => `${y}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`);
      return days.find((d) => isValidDateString(d) && d <= today && diffDays(today, d) <= 60) ?? null;
    }],
  ];
  for (const [pattern, read] of rules) {
    const m = pattern.exec(text), date = m && read(m);
    if (m && date && date >= addMonths(today, -3)) return { date, rest: cut(text, m) };
  }
  return null;
}

/** "1,250" is twelve hundred and fifty, "12,50" is twelve and a half. */
const plain = (n: string) => (/^\d+,\d{1,2}$/.test(n) ? n.replace(",", ".") : n.replaceAll(",", ""));

/** The amount: one marked as money first, then any that isn't counting something ("2 eggs", "for 3 coffees"); the largest of equals. */
function findAmount(text: string) {
  const found = [...text.matchAll(AMOUNT)].flatMap((m) => {
    const after = text.slice(m.index + m[0].length), value = Number(plain(m[3]));
    const marked = m[2] || m[4] || m[6], times = TIMES[(m[4] ?? m[5] ?? "")[0]?.toLowerCase()] ?? 1;
    const before = text.slice(0, m.index), counts = !LINK.test(after) && /(?:^|\b(?:for|of|x)\s*)$/i.test(before.trim());
    const year = value >= 1900 && value < 2100 && new RegExp(String.raw`${MONTH}\s*$`, "i").test(before);
    // "5l" of petrol is far more likely than five lakh, so a bare l needs the ₹ in front.
    if (!value || (!marked && (m[5] || COUNTED.test(after) || (value <= 31 && COUNTED_IF_SMALL.test(after)) || year))) return [];
    return [{ m, rank: marked ? 3 : counts ? 1 : 2, amount: times === 1 ? plain(m[3]) : String(Math.round(value * times * 100) / 100), size: value * times }];
  });
  return found.sort((a, b) => b.rank - a.rank || b.size - a.size)[0] ?? null;
}

/** "groceries 975 from salary #home", the way you'd say it. Whatever isn't an amount, a source, a day or a tag is what it was for. */
export function readMoney(text: string, today: DateString, names: readonly string[] = []): Said {
  const tags = [...text.matchAll(/(?:^|\s)#([\p{L}\p{M}\p{N}_-]{1,30})/gu)].map((m) => m[1].toLowerCase());
  let rest = text.replace(/(^|\s)#[\p{L}\p{M}\p{N}_-]*/gu, " ").trim();
  const from = findSource(rest, names);
  if (from) rest = cut(rest, from.match);
  const day = findDate(rest, today);
  if (day) rest = day.rest;
  const money = findAmount(rest);
  if (money) rest = cut(rest, money.m);
  const what = rest.replace(/\s+/g, " ").trim().replace(/^(?:(?:i|spent|paid|got|received|for|on)\s+)+/i, "").replace(/(?:^|\s+)(?:i|spent|paid|got|received|for|on|of)$/i, "").slice(0, 100);
  return { amount: money?.amount ?? null, what: what.charAt(0).toUpperCase() + what.slice(1), source: from?.source ?? null, tags: [...new Set(tags)], date: day?.date ?? today };
}

const KIND_OF: Record<string, SourceKind> = { checking: "bank", savings: "bank", credit_card: "card", cash: "cash" };

/** Which account you meant, or null when you don't have one like that yet. */
export function accountFor<A extends { name: string; type: string }>(source: Source, accounts: readonly A[]): A | null {
  const alike = accounts.filter((a) => !source.kind || KIND_OF[a.type] === source.kind);
  return alike.find((a) => source.word && a.name.toLowerCase().includes(source.word)) ?? (source.kind ? alike[0] : undefined) ?? null;
}

export type QuickAccount = { id: string; name: string; type: AccountType };
/** An account to start when you name a kind you haven't added. */
export const START = { bank: { name: "Bank", type: "checking" }, card: { name: "Card", type: "credit_card" }, cash: { name: "Cash", type: "cash" } } as const;

/** Where it came from, the way you'd say it. Several banks answer to one name; the first is the one used. */
function sources(accounts: readonly QuickAccount[], bankName: string) {
  const of = (...types: AccountType[]) => accounts.filter((a) => types.includes(a.type));
  const bank = of("checking", "savings")[0], cards = of("credit_card"), cash = of("cash")[0];
  const known = [
    ...(bank ? [{ id: bank.id, label: bankName }] : []),
    ...cards.map((c) => ({ id: c.id, label: cards.length > 1 ? c.name : "Card" })),
    ...(cash ? [{ id: cash.id, label: "Cash" }] : []),
  ];
  return known.length ? known : accounts.map((a) => ({ id: a.id, label: a.name }));
}

/** The account a line means: the one it names, else the one you picked, else the first. `starting` is one you don't have yet. */
export function accountMeant(accounts: readonly QuickAccount[], source: Source | null, spending: boolean, picked = "") {
  // Money comes in to a bank, and goes into investments from one. Only spending can be on a card.
  const from = spending ? sources(accounts, "Salary") : sources(accounts.filter((a) => a.type !== "credit_card"), "Bank");
  const meant = source && accountFor(source, accounts);
  // Said "card" without having one, or this is the first entry ever: it is started when you save.
  const starting: SourceKind | null = source ? (meant ? null : source.kind ?? "bank") : from.length ? null : "cash";
  const chosen = starting ? "" : meant?.id ?? from.find((f) => f.id === picked)?.id ?? from[0].id;
  return { from, starting, chosen, label: starting ? `${START[starting].name} (new)` : from.find((f) => f.id === chosen)?.label ?? meant?.name ?? "" };
}

/** Naming a budget in the line counts towards it; the longest name wins. */
export const budgetNamed = <B extends { name: string }>(what: string, budgets: readonly B[]): B | undefined =>
  [...budgets].sort((a, b) => b.name.length - a.name.length).find((b) => ` ${what.toLowerCase()} `.includes(` ${b.name.toLowerCase()} `));
