import { z } from "zod";
import { isValidDateString, type DateString } from "@/lib/dates";
import { parseBankDate } from "@/lib/finance/import-bank";
import { parseCSV } from "@/lib/fitness/import-csv";

export const seriesInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(60),
  unit: z.string().trim().max(20).optional(),
  direction: z.enum(["up", "down"]).default("up"),
});

export const seriesPatchSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  unit: z.string().trim().max(20).optional(),
  direction: z.enum(["up", "down"]).optional(),
  archived: z.boolean().optional(),
}).refine((o) => Object.keys(o).length > 0, "Change at least one thing");

export const pointsInputSchema = z.object({
  points: z
    .array(
      z.object({
        date: z.string().refine(isValidDateString),
        value: z.number().finite().refine((n) => Math.abs(n) < 1e11),
        note: z.string().max(200).optional(),
      }),
    )
    .min(1)
    .max(5000),
});

/** "Body weight (kg)" → "body_weight_kg": the stable per-user key. */
export function seriesKey(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "metric";
}

/** "1,250" is a thousand, "79,4" is a decimal. */
const plain = (cell: string) => { const n = cell.trim(); return /^-?\d+,\d{1,2}$/.test(n) ? n.replace(",", ".") : n.replace(/,/g, ""); };

export type MetricParse = {
  points: { date: DateString; value: number }[];
  skipped: { line: number; reason: string }[];
  unrecognised: boolean;
};

/**
 * Two-column-ish CSV → dated values. Uses the first column that reads as a date
 * and the first numeric column after it, so exports from step counters, scales
 * or a hand-made sheet all work. A header row is optional. Repeated dates keep
 * the LAST value (a re-exported day is a correction, not a second reading).
 */
export function parseMetricCSV(text: string): MetricParse {
  const table = parseCSV(text.replace(/^﻿/, ""));
  const skipped: MetricParse["skipped"] = [];
  const byDate = new Map<string, number>();
  let dateCol = -1;
  let valueCol = -1;
  table.forEach((row, i) => {
    if (dateCol < 0) {
      const d = row.findIndex((c) => parseBankDate(c));
      const v = d >= 0 ? row.findIndex((c, j) => j !== d && c.trim() !== "" && Number.isFinite(Number(plain(c)))) : -1;
      if (d >= 0 && v >= 0) { dateCol = d; valueCol = v; } else return; // header or junk before data
    }
    const date = parseBankDate(row[dateCol] ?? "");
    const raw = plain(row[valueCol] ?? "");
    const value = raw === "" ? NaN : Number(raw);
    if (!date) return void skipped.push({ line: i + 1, reason: "Unreadable date" });
    if (!Number.isFinite(value) || Math.abs(value) >= 1e11) return void skipped.push({ line: i + 1, reason: "No number" });
    byDate.set(date, value);
  });
  const points = [...byDate].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
  return { points, skipped, unrecognised: dateCol < 0 };
}
