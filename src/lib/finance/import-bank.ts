/**
 * import-bank.ts — bank / UPI statement CSV → transactions.
 *
 * Statements differ in header names, date style and whether money is one signed
 * column or separate debit/credit columns, so columns are found from the header
 * row by alias, not by position. Dates like 03/04/2026 are read DAY first
 * (Indian banks). Anything unreadable is reported with its line, never dropped
 * silently. BROWSER-PORTABLE: parsed on the device, only clean rows are sent.
 */
import { isValidDateString, type DateString } from "@/lib/dates";
import { parseCSV } from "@/lib/fitness/import-csv";

type BankRow = { date: DateString; amountMinor: number; payee: string };
export type BankParse = {
  rows: BankRow[];
  skipped: { line: number; reason: string }[];
  /** True when the header row wasn't recognised, so nothing was read. */
  unrecognised: boolean;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

export function parseBankDate(raw: string): DateString | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let hit: RegExpMatchArray | null;
  if ((hit = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, m, d] = [+hit[1], +hit[2], +hit[3]];
  else if ((hit = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/))) {
    [d, m, y] = [+hit[1], +hit[2], +hit[3]];
    if (hit[3].length === 2) y += 2000;
  } else if ((hit = s.match(/^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ ,-]+(\d{4}|\d{2})\b/))) {
    d = +hit[1];
    m = MONTHS.indexOf(hit[2].toLowerCase()) + 1;
    y = +hit[3] + (hit[3].length === 2 ? 2000 : 0);
  } else return null;
  const out = `${y}-${pad(m)}-${pad(d)}`;
  return m >= 1 && isValidDateString(out) ? out : null;
}

/** "1,23,456.50", "₹ 500", "(250.00)", "500 Dr" → signed minor units, or null. Dr is out, Cr is in. `decimals` is the currency's: 0 for yen. */
export function parseBankAmount(raw: string, decimals = 2): number | null {
  let s = raw.trim();
  if (!s) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1); }
  const suffix = s.match(/\s*(dr|cr)\.?$/i);
  if (suffix) { sign = suffix[1].toLowerCase() === "dr" ? -1 : 1; s = s.slice(0, suffix.index); }
  s = s.replace(/[₹$€£,\s]|rs\.?|inr/gi, "");
  if (s.startsWith("-")) { sign = -sign; s = s.slice(1); } else if (s.startsWith("+")) s = s.slice(1);
  const hit = s.match(/^(\d+)(?:\.(\d{1,3}))?$/), part = hit?.[2] ?? "";
  // Statements print two places even for yen, so spare ones are fine while they are zeros.
  if (!hit || part.length > Math.max(2, decimals) || /[1-9]/.test(part.slice(decimals))) return null;
  const minor = +hit[1] * 10 ** decimals + +part.slice(0, decimals).padEnd(decimals, "0");
  return Number.isSafeInteger(minor) ? sign * minor : null;
}

const find = (header: string[], re: RegExp) => header.findIndex((h) => re.test(h));

/** A column that says which way the money went, for statements whose amounts are all positive. */
const WAYS = [/^(dr|debit)\s*\/\s*(cr|credit)$|^(cr|credit)\s*\/\s*(dr|debit)$/, /^(transaction |txn )?type$/];

export function parseBankCSV(text: string, decimals = 2): BankParse {
  const table = parseCSV(text.replace(/^﻿/, ""));
  const h = table.findIndex((r) => find(r.map((c) => c.trim().toLowerCase()), /date/) >= 0 && r.length > 2);
  if (h < 0) return { rows: [], skipped: [], unrecognised: true };
  const header = table[h].map((c) => c.trim().toLowerCase());
  const date = find(header, /^(txn|transaction|value|posting)?\s*date$|^date/);
  const text_ = find(header, /narration|description|particulars|details|remarks|payee|merchant|reference/);
  const amount = find(header, /^(transaction )?amount/);
  const debit = find(header, /debit|withdraw/);
  const credit = find(header, /credit|deposit/);
  const way = WAYS.map((re) => find(header, re)).find((i) => i >= 0) ?? -1;
  if (date < 0 || (amount < 0 && debit < 0 && credit < 0)) return { rows: [], skipped: [], unrecognised: true };

  const rows: BankRow[] = [];
  const skipped: BankParse["skipped"] = [];
  table.slice(h + 1).forEach((r, i) => {
    const line = h + i + 2;
    if (r.every((c) => !c.trim())) return;
    const day = parseBankDate(r[date] ?? "");
    if (!day) return void skipped.push({ line, reason: "Unreadable date" });
    let amt: number | null = null;
    if (amount >= 0 && (r[amount] ?? "").trim()) {
      amt = parseBankAmount(r[amount], decimals);
      const went = (r[way] ?? "").trim();
      if (amt !== null && /^(dr|debit|d|withdrawal)\.?$/i.test(went)) amt = -Math.abs(amt);
      else if (amt !== null && /^(cr|credit|c|deposit)\.?$/i.test(went)) amt = Math.abs(amt);
    } else {
      const out = debit >= 0 ? parseBankAmount(r[debit] ?? "", decimals) : null;
      const inn = credit >= 0 ? parseBankAmount(r[credit] ?? "", decimals) : null;
      if (out) amt = -Math.abs(out);
      else if (inn) amt = Math.abs(inn);
    }
    if (amt === null || amt === 0) return void skipped.push({ line, reason: "No amount" });
    if (Math.abs(amt) > 2_000_000_000) return void skipped.push({ line, reason: "Amount too large" });
    rows.push({ date: day, amountMinor: amt, payee: (text_ >= 0 ? r[text_] ?? "" : "").trim().slice(0, 200) });
  });
  return { rows, skipped, unrecognised: false };
}
