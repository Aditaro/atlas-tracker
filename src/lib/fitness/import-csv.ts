/**
 * import-csv.ts — bringing your training history in from another app.
 *
 * Every one of these apps exports the same thing in a different dialect: ONE
 * ROW PER SET, carrying a date, an exercise name, and some mix of
 * weight / reps / distance / time. So this reads a column MAP built from the
 * header rather than from fixed positions, which means supporting a new app is
 * usually a few header aliases rather than another importer.
 *
 * Verified against the real export headers of:
 *   FitNotes (Android)  Date,Exercise,Category,Weight,Weight Unit,Reps,…
 *   FitNotes 2 (iOS)    Date,Exercise,Category,Weight (kg),Weight (lbs),Reps,…
 *   Strong              Date,Workout Name,Duration,Exercise Name,Set Order,…
 *   Hevy                title,start_time,…,exercise_title,set_index,weight_kg,…
 *                       (weight_lbs and distance_miles when the app is set to those)
 *
 * Anything else falls through to loose header matching, which covers the
 * spreadsheet round-trips people actually have on disk, as long as the file
 * has a date, an exercise name, and something measured.
 *
 * BROWSER-PORTABLE — see the header of sets.ts. Parsing happens on the device
 * so a 4 MB export is never uploaded just to be told it is unreadable.
 */
import { isValidDateString } from "@/lib/dates";
import type { SetKind } from "./sets";

export const LB_TO_KG = 0.45359237;

/* --------------------------------------------------------------- parsing */

/**
 * Split CSV into rows of fields.
 *
 * Hand-rolled rather than a dependency because the hard part is one rule —
 * a doubled quote inside a quoted field is a literal quote — and exports from
 * these apps do contain commas and newlines inside notes fields. Handles CRLF,
 * and a trailing newline does not produce a phantom final row.
 */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let started = false;

  const endField = () => {
    row.push(field);
    field = "";
    started = false;
  };
  const endRow = () => {
    endField();
    // A blank trailing line is not a record.
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
  };

  // Skips a byte order mark: before a quote, it would make the quote part of the first field.
  // Strong puts semicolons between columns in some countries, where the comma is in the numbers.
  const top = text.slice(0, text.search(/\n|$/)), comma = top.split(";").length > top.split(",").length ? ";" : ",";
  for (let i = text.startsWith("\uFEFF") ? 1 : 0; i < text.length; i++) {
    const char = text[i];

    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && !started) {
      quoted = true;
      started = true;
    } else if (char === comma) {
      endField();
    } else if (char === "\r") {
      // Swallowed; the \n that follows ends the row.
    } else if (char === "\n") {
      endRow();
    } else {
      field += char;
      started = true;
    }
  }

  if (field !== "" || row.length > 0) endRow();
  return rows;
}

/* ------------------------------------------------------------ the dialect */

export type Source = "hevy" | "strong" | "fitnotes" | "unknown";

/** Which app wrote this, from the header alone. */
export function detectSource(header: readonly string[]): Source {
  const keys = new Set(header.map(normalizeHeader));
  if (keys.has("exercise_title") && (keys.has("weight_kg") || keys.has("weight_lbs"))) return "hevy";
  if (keys.has("workout name") && keys.has("set order")) return "strong";
  if (keys.has("exercise") && keys.has("category")) return "fitnotes";
  return "unknown";
}

const normalizeHeader = (value: string) =>
  value.trim().toLowerCase().replace(/^﻿/, "");

/**
 * Header aliases, per field. First match in the header wins.
 *
 * Order matters within a field: `weight (kg)` must be tried before `weight`,
 * or FitNotes 2's kg column loses to its own generic one.
 */
const ALIASES = {
  date: ["date", "start_time", "workout date"],
  workout: ["workout name", "title", "workout"],
  exercise: ["exercise name", "exercise_title", "exercise", "exercise title"],
  setIndex: ["set order", "set_index", "set number", "set"],
  setType: ["set_type", "kind", "type"],
  weightKg: ["weight (kg)", "weight_kg", "weight"],
  weightLb: ["weight (lbs)", "weight_lbs", "weight_lb", "weight (lb)"],
  weightUnit: ["weight unit", "weight_unit"],
  reps: ["reps", "repetitions", "rep"],
  distance: ["distance (m)", "distance_km", "distance_miles", "distance"],
  distanceUnit: ["distance unit", "distance_unit"],
  seconds: ["seconds", "duration_seconds", "time", "duration"],
  rpe: ["rpe"],
  notes: ["notes", "note", "comment", "exercise_notes"],
} as const;

type Field = keyof typeof ALIASES;

/** Letters and digits only, so punctuation and spacing stop mattering. */
const squash = (value: string) => value.replace(/[^a-z0-9]/g, "");

/**
 * Field → column index, for the header this file actually has.
 *
 * Three passes, each skipping columns an earlier pass already claimed:
 *
 *   1. exact          `weight (kg)`
 *   2. punctuation-blind  `Distance (km)` ↔ `distance_km`
 *   3. prefix         `Reps Completed` → reps, `Weight (kgs)` → weight
 *
 * The passes are separate on purpose. Doing prefix per-field would let the
 * generic `weight` alias swallow `Weight (lbs)` before `weightLb` ever sees
 * it — and then a pounds column imports as kilograms, silently, at 2.2× the
 * real load. Running every field through the stricter passes first is what
 * stops that.
 */
export function columnMap(header: readonly string[]): Partial<Record<Field, number>> {
  const keys = header.map(normalizeHeader);
  const squashed = keys.map(squash);
  const map: Partial<Record<Field, number>> = {};
  const claimed = new Set<number>();
  const fields = Object.keys(ALIASES) as Field[];

  const take = (field: Field, index: number) => {
    if (index === -1 || claimed.has(index) || map[field] !== undefined) return;
    map[field] = index;
    claimed.add(index);
  };

  for (const field of fields) {
    for (const alias of ALIASES[field]) take(field, keys.indexOf(alias));
  }
  for (const field of fields) {
    for (const alias of ALIASES[field]) take(field, squashed.indexOf(squash(alias)));
  }
  for (const field of fields) {
    for (const alias of ALIASES[field]) {
      // The alias must end on a word boundary, so `reps` matches
      // "Reps Completed" but never the middle of an unrelated word.
      take(
        field,
        keys.findIndex(
          (key) =>
            key.startsWith(alias) &&
            (key.length === alias.length || /[^a-z0-9]/.test(key[alias.length])),
        ),
      );
    }
  }
  return map;
}

/* ----------------------------------------------------------------- values */

/**
 * A number, from a field that may use either comma convention.
 *
 * Stripping every comma turns a European decimal `92,5` into `925` — a 92.5 kg
 * squat recorded as 925 kg, or a 400 because it blows the schema's ceiling.
 * These exports QUOTE such fields precisely so the comma survives the split,
 * so the values really do arrive here.
 *
 * A single comma with one or two digits after it is a decimal separator;
 * anything else is thousands grouping. `1,234` stays 1234 and `92,5` becomes
 * 92.5. Three digits after a lone comma is genuinely ambiguous, and thousands
 * is the commoner reading.
 */
const num = (value: string | undefined): number | null => {
  if (value == null) return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;

  const decimalComma = /^-?\d+,\d{1,2}$/.test(trimmed);
  const parsed = Number(
    decimalComma ? trimmed.replace(",", ".") : trimmed.replace(/,/g, ""),
  );
  return Number.isFinite(parsed) ? parsed : null;
};

/** Seconds, or a clock: FitNotes writes 0:30:00. */
const seconds = (value: string | undefined): number | null => {
  const clock = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(value?.trim() ?? "");
  return clock ? Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]) : num(value);
};

/**
 * Which way round a `nn/nn/yyyy` file writes its dates.
 *
 * There is no way to tell from a single ambiguous value, so it is decided per
 * FILE: one date with a first part above 12 proves day-first, one with a
 * second part above 12 proves month-first. A file where every date is
 * ambiguous gets the day-first default, which is what everywhere except the
 * United States uses — and Hevy and Strong both write ISO anyway, so this only
 * ever applies to hand-rolled exports.
 */
export type DateOrder = "dmy" | "mdy";

export function detectDateOrder(values: readonly string[]): DateOrder {
  for (const value of values) {
    const match = value.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-]\d{4}/);
    if (!match) continue;
    if (Number(match[1]) > 12) return "dmy";
    if (Number(match[2]) > 12) return "mdy";
  }
  return "dmy";
}

/**
 * Dates arrive in a dozen shapes. Recognised, in order:
 *   2026-08-24, 2026-08-24 18:30:00, 2026-08-24T18:30:00Z  (ISO — most apps)
 *   24/08/2026 or 08/24/2026, per `order`                   (ambiguous ones)
 *   Aug 24, 2026                                            (FitNotes exports)
 *
 * Returns a plain YYYY-MM-DD, or null. Never `new Date(string)` on a bare
 * date — that parses as UTC and shifts the day backwards for anyone east of
 * Greenwich, which is the whole reason src/lib/dates.ts exists.
 *
 * The result is CHECKED before it is returned. A shape like "2026-24-08" fits
 * the regex the wire schema uses, reaches Postgres, and aborts the whole
 * import transaction with no partial progress and nothing pointing at the
 * offending row — the exact opposite of this module's contract.
 */
export function parseWhen(value: string, order: DateOrder = "dmy"): string | null {
  const raw = value.trim();
  if (raw === "") return null;

  const checked = (date: string) => (isValidDateString(date) ? date : null);

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return checked(`${iso[1]}-${iso[2]}-${iso[3]}`);

  const slashed = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (slashed) {
    const [, first, second, year] = slashed;
    const [day, month] = order === "mdy" ? [second, first] : [first, second];
    return checked(`${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`);
  }

  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  // "12 Nov 2026, 18:00" is what Hevy writes; "Nov 12, 2026" is what Strong and spreadsheets do.
  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})/.exec(raw);
  const monthFirst = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(raw);
  const [name, day, year] = dayFirst ? [dayFirst[2], dayFirst[1], dayFirst[3]] : monthFirst ? [monthFirst[1], monthFirst[2], monthFirst[3]] : [];
  const month = name ? MONTHS.indexOf(name.slice(0, 3).toLowerCase()) : -1;
  return month >= 0 ? checked(`${year}-${String(month + 1).padStart(2, "0")}-${day!.padStart(2, "0")}`) : null;
}

/** Hevy marks warm-ups in words. Strong puts W, D or F where the set's number would be. */
function setKindOf(value: string | undefined): SetKind {
  const token = (value ?? "").trim().toLowerCase();
  if (token === "w" || token === "warmup" || token === "warm up" || token === "warm-up") return "warmup";
  if (token === "d" || token === "drop" || token === "dropset") return "drop";
  if (token === "f" || token === "failure") return "failure";
  return "normal";
}

/* ------------------------------------------------------------ the result */

/** One imported set, in Atlas's units. */
export type ImportedSet = {
  date: string;
  /** The session this belongs to — a title where the export has one. */
  workout: string | null;
  exerciseName: string;
  setIndex: number;
  kind: SetKind;
  reps: number | null;
  weightKg: number | null;
  distanceM: number | null;
  durationS: number | null;
  rpe: number | null;
};

export type ParseResult = {
  source: Source;
  sets: ImportedSet[];
  /** Rows that could not be read, with a reason. Never silently dropped. */
  skipped: { line: number; reason: string }[];
  /** Distinct exercise names in the file, in first-seen order. */
  exerciseNames: string[];
  /** True when there is no date and exercise column, so nothing was read. */
  unrecognised: boolean;
  /** True when nothing in the file says kg or pounds, so its weights were read as kg. */
  guessedKg?: boolean;
};

/**
 * Read an export into sets.
 *
 * A row that cannot be read is REPORTED, never dropped quietly: an import that
 * says "1,182 sets" while having discarded 40 of them is worse than one that
 * admits it, because you will never find the gap afterwards.
 */
export function parseWorkoutCSV(text: string): ParseResult {
  const rows = parseCSV(text);
  const skipped: { line: number; reason: string }[] = [];

  const header = rows[0] ?? [];
  const source = detectSource(header);
  const map = columnMap(header);

  if (map.date === undefined || map.exercise === undefined) {
    return {
      source,
      sets: [],
      skipped: [
        {
          line: 1,
          reason: "No date and exercise columns. This doesn't look like a set log.",
        },
      ],
      exerciseNames: [],
      unrecognised: true,
    };
  }

  const at = (row: string[], field: Field) => {
    const index = map[field];
    return index === undefined ? undefined : row[index];
  };

  // Decided once, from every date in the file, before a single row is read.
  const order = detectDateOrder(
    rows.slice(1).map((row) => row[map.date!] ?? ""),
  );

  const sets: ImportedSet[] = [];
  const names: string[] = [];
  const seen = new Set<string>();
  /** Per (date, workout, exercise), for exports with no set-order column. */
  const counters = new Map<string, number>();

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const line = i + 1;

    const date = parseWhen(at(row, "date") ?? "", order);
    if (!date) {
      skipped.push({ line, reason: "Unreadable date" });
      continue;
    }

    // Cut to what the server takes: one long name must not refuse the whole file.
    // Strong gives each rest its own row. It isn't a set.
    if (/^rest timer$/i.test((at(row, "setIndex") ?? "").trim())) continue;

    const exerciseName = (at(row, "exercise") ?? "").trim().slice(0, 200);
    if (exerciseName === "") {
      skipped.push({ line, reason: "No exercise name" });
      continue;
    }

    // Weight: an explicit kg column wins; otherwise a unit column decides;
    // otherwise assume kg, which is what every one of these apps defaults to.
    let weightKg = num(at(row, "weightKg"));
    const weightLb = num(at(row, "weightLb"));
    if (weightKg == null && weightLb != null) {
      weightKg = Math.round(weightLb * LB_TO_KG * 1000) / 1000;
    } else if (weightKg != null) {
      const unit = (at(row, "weightUnit") ?? "").trim().toLowerCase();
      if (unit === "lbs" || unit === "lb") {
        weightKg = Math.round(weightKg * LB_TO_KG * 1000) / 1000;
      }
    }

    // Distance: Hevy exports kilometres in a named column, everyone else
    // exports a bare number with a separate unit.
    const rawDistance = num(at(row, "distance"));
    let distanceM: number | null = null;
    if (rawDistance != null) {
      const header = map.distance !== undefined ? normalizeHeader(rows[0][map.distance]) : "";
      const unit = (at(row, "distanceUnit") ?? "").trim().toLowerCase();
      const inKm = header.includes("_km") || header.includes("(km)") || unit === "km" || unit === "kilometres";
      const inMiles = header.includes("_mi") || header.includes("(mi") || unit === "miles" || unit === "mi";
      /*
       * Strong writes a bare `Distance` column in whatever unit the app is set
       * to, with nothing to say which. Reading it as metres turns a 5.2 km run
       * into 5 metres — off by a thousand and silently wrong.
       *
       * Nobody logs a cardio distance of five metres, so a bare value under
       * 100 is read as kilometres and 100 or more as metres. A heuristic, and
       * a deliberate one: it is right for every plausible input and the
       * alternative is confidently wrong.
       */
      const bare = !inKm && !inMiles && unit === "";
      distanceM = Math.round(
        inKm
          ? rawDistance * 1000
          : inMiles
            ? rawDistance * 1609.344
            : bare && rawDistance < 100
              ? rawDistance * 1000
              : rawDistance,
      );
    }

    const reps = num(at(row, "reps"));
    const durationS = seconds(at(row, "seconds"));
    const rpe = num(at(row, "rpe"));
    const kind = setKindOf(at(row, "setType") ?? at(row, "setIndex"));

    // A row with nothing measured is a header repeat or a spacer, not a set.
    if (reps == null && weightKg == null && distanceM == null && durationS == null) {
      skipped.push({ line, reason: "Nothing logged on this row" });
      continue;
    }

    /*
     * Range-check HERE, where a bad row can be skipped and named.
     *
     * The wire schema bounds these too, but there a single out-of-range value
     * rejects the entire payload behind "That file couldn't be read" with
     * nothing pointing at the row. A misparsed thousands separator — `"1,250"`
     * in a weight column — is exactly how that happens, and this module's
     * contract is that a bad row is reported, not that the file is refused.
     */
    const outside = (value: number | null, max: number) => value != null && (value < 0 || value > max);
    const outOfRange =
      outside(weightKg, 1000) || outside(reps, 1000) || outside(durationS, 86_400) || outside(distanceM, 1_000_000) || outside(rpe, 10);
    if (outOfRange) {
      skipped.push({
        line,
        reason: "These numbers can't be right. Check the units on this row",
      });
      continue;
    }

    const workout = (at(row, "workout") ?? "").trim().slice(0, 120) || null;

    const explicitIndex = num(at(row, "setIndex"));
    const key = `${date}|${workout ?? ""}|${exerciseName}`;
    const next = (counters.get(key) ?? 0) + 1;
    counters.set(key, next);

    sets.push({
      date,
      workout,
      exerciseName,
      // Normalised to zero-based. Strong counts from 1, Hevy from 0, and
      // exports with no column at all get their position in the file.
      setIndex: explicitIndex != null ? Math.min(500, Math.max(0, explicitIndex - (source === "hevy" ? 0 : 1))) : next - 1,
      kind,
      reps,
      weightKg,
      distanceM,
      durationS,
      rpe,
    });

    if (!seen.has(exerciseName)) {
      seen.add(exerciseName);
      names.push(exerciseName);
    }
  }

  const guessedKg = map.weightKg !== undefined && map.weightUnit === undefined && !/kg/.test(normalizeHeader(header[map.weightKg])) && sets.some((s) => s.weightKg);
  return { source, sets, skipped, exerciseNames: names, unrecognised: false, guessedKg };
}

/* ---------------------------------------------------------- grouping */

export type ImportedWorkout = {
  date: string;
  name: string | null;
  exercises: {
    exerciseName: string;
    sets: ImportedSet[];
  }[];
};

/**
 * Group sets into sessions.
 *
 * Keyed on (date, workout title). FitNotes has no notion of a workout at all,
 * so every set on a day becomes one session — which is the honest reading:
 * the file does not say otherwise, and inventing a split would be worse than
 * merging two gym trips into one day.
 */
export function groupWorkouts(sets: readonly ImportedSet[]): ImportedWorkout[] {
  const byWorkout = new Map<string, ImportedWorkout>();

  for (const set of sets) {
    const key = `${set.date}|${set.workout ?? ""}`;
    let workout = byWorkout.get(key);
    if (!workout) {
      workout = { date: set.date, name: set.workout, exercises: [] };
      byWorkout.set(key, workout);
    }

    let entry = workout.exercises.find((e) => e.exerciseName === set.exerciseName);
    if (!entry) {
      entry = { exerciseName: set.exerciseName, sets: [] };
      workout.exercises.push(entry);
    }
    entry.sets.push(set);
  }

  return [...byWorkout.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/* -------------------------------------------------------------- matching */

/**
 * Match an imported name against the catalogue.
 *
 * Exact first, then a normalised comparison that ignores case, punctuation and
 * word order — "Bench Press (Barbell)" and "Barbell Bench Press" are the same
 * lift, and every one of these apps names it differently.
 *
 * Deliberately conservative: anything it is not sure about comes back null and
 * becomes one of your own exercises, because a wrong match silently files a
 * year of squats under leg press.
 */
export function matchExercise(
  name: string,
  catalogue: readonly { id: string; name: string }[],
): string | null {
  const exact = catalogue.find(
    (row) => row.name.toLowerCase() === name.toLowerCase(),
  );
  if (exact) return exact.id;

  const wanted = wordSet(name);
  if (wanted.size === 0) return null;

  for (const row of catalogue) {
    const candidate = wordSet(row.name);
    if (candidate.size !== wanted.size) continue;
    let same = true;
    for (const word of wanted) {
      if (!candidate.has(word)) {
        same = false;
        break;
      }
    }
    if (same) return row.id;
  }
  return null;
}

/** Lowercased words, punctuation stripped, order and duplicates discarded. */
function wordSet(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 0),
  );
}
