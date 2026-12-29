/**
 * macros.ts — scaling food, and adding up a day.
 *
 * The whole calculation layer for the food module. Small on purpose: a food
 * records its numbers per serving, an entry records how much you had, and
 * everything else is multiplication.
 *
 * The one idea worth stating: **unknown is not zero.** A food with no fibre
 * figure has not told you it contains no fibre. Sums here treat a missing
 * value as zero because a total has to be a number, but they also report
 * WHICH fields were incomplete and how many entries were responsible, so the
 * screen can say "plus 3 items with no fibre listed" rather than quietly
 * under-reporting.
 *
 * BROWSER-PORTABLE. Nothing here may import the database, Drizzle,
 * `server-only` or a Node built-in — see docs/offline-design.md.
 */

/** The fields a food carries, in the order they are read on screen. */
export const MACROS = ["proteinG", "carbsG", "fatG", "fibreG", "sugarG"] as const;
export type MacroKey = (typeof MACROS)[number];

/** Every tracked field, calories included. */
export const NUTRIENTS = ["kcal", ...MACROS] as const;
export type NutrientKey = (typeof NUTRIENTS)[number];

export const NUTRIENT_LABEL: Record<NutrientKey, string> = {
  kcal: "Calories",
  proteinG: "Protein",
  carbsG: "Carbs",
  fatG: "Fat",
  fibreG: "Fibre",
  sugarG: "Sugar",
};

export const NUTRIENT_UNIT: Record<NutrientKey, string> = {
  kcal: "kcal",
  proteinG: "g",
  carbsG: "g",
  fatG: "g",
  fibreG: "g",
  sugarG: "g",
};

/** Atwater factors — kilocalories per gram. Fibre is deliberately absent. */
export const KCAL_PER_GRAM = { proteinG: 4, carbsG: 4, fatG: 9 } as const;

/** A food's figures, as stored. Null means UNKNOWN. */
export type FoodNutrition = {
  servingSize: number;
  servingUnit: string;
  kcal: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fibreG: number | null;
  sugarG: number | null;
};

/**
 * What one entry contributed. Nulls preserved for the macros — see the file
 * header. `kcal` is not nullable, because a food cannot be stored without it.
 */
export type NutrientAmounts = { kcal: number } & Record<MacroKey, number | null>;

/**
 * Scale a food to the amount you actually ate.
 *
 * `amount` is in the food's own `servingUnit`, so 150 of a per-100 g food is
 * 1.5 servings. A serving size of zero would be a divide-by-zero and is
 * treated as "no information" rather than as infinity.
 */
export function scaleFood(food: FoodNutrition, amount: number): NutrientAmounts {
  const servings =
    food.servingSize > 0 && Number.isFinite(amount) ? amount / food.servingSize : 0;

  const scale = (value: number | null) =>
    value == null ? null : round(value * servings);

  return {
    kcal: round(food.kcal * servings),
    proteinG: scale(food.proteinG),
    carbsG: scale(food.carbsG),
    fatG: scale(food.fatG),
    fibreG: scale(food.fibreG),
    sugarG: scale(food.sugarG),
  };
}

/** Two decimals. Food labels are not more precise than this and neither are we. */
const round = (value: number) => Math.round(value * 100) / 100;

/**
 * A day's totals.
 *
 * `unknown` counts, per field, how many entries could not contribute because
 * the food has no figure for it. A nonzero count means `totals` is a FLOOR,
 * not a measurement, and the UI must say so.
 */
export type DayTotals = {
  totals: Record<NutrientKey, number>;
  unknown: Record<NutrientKey, number>;
  entries: number;
};

export function sumEntries(
  entries: readonly { food: FoodNutrition; amount: number }[],
): DayTotals {
  const totals = blank(0);
  const unknown = blank(0);

  for (const entry of entries) {
    const scaled = scaleFood(entry.food, entry.amount);
    for (const key of NUTRIENTS) {
      const value = scaled[key];
      if (value == null) unknown[key] += 1;
      else totals[key] += value;
    }
  }

  for (const key of NUTRIENTS) totals[key] = round(totals[key]);
  return { totals, unknown, entries: entries.length };
}

function blank<T>(value: T): Record<NutrientKey, T> {
  return {
    kcal: value,
    proteinG: value,
    carbsG: value,
    fatG: value,
    fibreG: value,
    sugarG: value,
  };
}

/** What you're aiming at. Every field optional. */
export type Targets = Partial<Record<NutrientKey, number | null>>;

export type Progress = {
  key: NutrientKey;
  total: number;
  target: number | null;
  /** 0–1, clamped for the bar. Null when there is no target to measure against. */
  fraction: number | null;
  /** Signed: positive is still to go, negative is over. Null without a target. */
  remaining: number | null;
  /** Some contributing food had no figure for this, so `total` is a floor. */
  incomplete: boolean;
};

/**
 * Today against your targets.
 *
 * A field with no target still comes back — you can track something without
 * aiming at it, and hiding it would make the day look emptier than it was.
 */
export function progressFor(day: DayTotals, targets: Targets): Progress[] {
  return NUTRIENTS.map((key) => {
    const total = day.totals[key];
    const target = targets[key] ?? null;
    return {
      key,
      total,
      target,
      fraction:
        target && target > 0 ? Math.min(1, Math.max(0, total / target)) : null,
      remaining: target && target > 0 ? round(target - total) : null,
      incomplete: day.unknown[key] > 0,
    };
  });
}

/**
 * Share of calories from each macro.
 *
 * Computed from the MACROS, not from the stored `kcal`, and the two will
 * disagree slightly — labels round, and alcohol and fibre are not in the
 * Atwater factors. The split is about proportion, so it is normalised to the
 * macros that are actually present; `coverage` says how much of the logged
 * calories that accounts for, so a day of half-described food is visibly so.
 */
export type MacroSplit = {
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Macro-derived kcal ÷ logged kcal. 1 when they agree. */
  coverage: number | null;
};

export function macroSplit(totals: Record<NutrientKey, number>): MacroSplit | null {
  const energy = {
    proteinG: totals.proteinG * KCAL_PER_GRAM.proteinG,
    carbsG: totals.carbsG * KCAL_PER_GRAM.carbsG,
    fatG: totals.fatG * KCAL_PER_GRAM.fatG,
  };
  const fromMacros = energy.proteinG + energy.carbsG + energy.fatG;
  if (fromMacros <= 0) return null;

  return {
    proteinG: round(energy.proteinG / fromMacros),
    carbsG: round(energy.carbsG / fromMacros),
    fatG: round(energy.fatG / fromMacros),
    coverage: totals.kcal > 0 ? round(fromMacros / totals.kcal) : null,
  };
}

/**
 * Calories implied by a food's own macros, for the entry form.
 *
 * Not a correction — plenty of real labels disagree with their own macros by a
 * few percent, and the label is what you ate. It is a sanity check: a food
 * claiming 100 kcal and 40 g of fat has a typo in it.
 */
/** Absent and null both mean UNKNOWN, so both are accepted. */
export type PartialMacros = Partial<Record<MacroKey, number | null | undefined>>;

export function impliedKcal(food: PartialMacros): number | null {
  const present = (["proteinG", "carbsG", "fatG"] as const).filter(
    (key) => food[key] != null,
  );
  if (present.length === 0) return null;
  return round(
    present.reduce((total, key) => total + (food[key] ?? 0) * KCAL_PER_GRAM[key], 0),
  );
}

/** True when the stated calories are wildly out of step with the macros. */
export function kcalLooksWrong(
  kcal: number,
  food: PartialMacros,
  tolerance = 0.25,
): boolean {
  const implied = impliedKcal(food);
  // Needs all three to be a fair comparison — protein alone implies nothing.
  if (implied == null || implied <= 0) return false;
  if (food.proteinG == null || food.carbsG == null || food.fatG == null) return false;
  if (kcal <= 0) return true;
  return Math.abs(kcal - implied) / implied > tolerance;
}

/**
 * Did a day hit one goal? Null when either number is unknown.
 *
 * Protein and fibre are minimums, sugar is a ceiling, and calories, carbs and
 * fat are aims: within 10% either side counts. Multiplied out rather than
 * divided so the 10% edge is exact.
 */
export function hitGoal(
  nutrient: NutrientKey,
  amount: number | null | undefined,
  target: number | null | undefined,
): boolean | null {
  if (amount == null || target == null) return null;
  switch (nutrient) {
    case "proteinG":
    case "fibreG":
      return amount >= target;
    case "sugarG":
      return amount <= target;
    default:
      return Math.abs(amount - target) * 10 <= target;
  }
}

/**
 * Where the day stands, in a few words, about the goal that most needs you: protein first, then calories.
 * Null when there is nothing to say it about.
 */
export function macroWords(amounts: TypedDay, targets: Targets): string | null {
  const aimed = (["proteinG", "kcal", "carbsG", "fatG"] as const).filter((key) => targets[key] != null);
  if (aimed.length === 0) return null;
  const known = aimed.filter((key) => amounts[key] != null);
  if (known.length === 0) return "Nothing logged yet today";
  const open = known.find((key) => !hitGoal(key, amounts[key], targets[key]));
  if (!open) return known.length === aimed.length ? "Every goal met today" : "On target so far";
  const left = Math.round(targets[open]! - amounts[open]!), what = open === "kcal" ? "kcal" : `g of ${NUTRIENT_LABEL[open].toLowerCase()}`;
  return left >= 0 ? `${left.toLocaleString("en-IN")} ${what} to go` : `${(-left).toLocaleString("en-IN")} ${what} over`;
}

/** A day typed in from another app. Null, or absent, means "not typed". */
export type TypedDay = Partial<Record<NutrientKey, number | null>>;

/**
 * What each nutrient came to. A typed figure replaces the logged sum for that
 * nutrient, and an empty typed field falls back to the logged sum. Null where
 * neither side has a number.
 */
export function dayAmounts(
  logged: DayTotals,
  typed: TypedDay | null,
): Record<NutrientKey, number | null> {
  const amounts = blank<number | null>(null);
  for (const key of NUTRIENTS) {
    const typedValue = typed?.[key];
    if (typedValue != null) amounts[key] = typedValue;
    else if (logged.entries > logged.unknown[key]) amounts[key] = logged.totals[key];
  }
  return amounts;
}

/** The day screen's totals with a typed day applied. Same shape as sumEntries. */
export function withTypedDay(logged: DayTotals, typed: TypedDay | null): DayTotals {
  if (!typed) return logged;
  const amounts = dayAmounts(logged, typed);
  const totals = blank(0);
  const unknown = blank(0);
  for (const key of NUTRIENTS) {
    totals[key] = amounts[key] ?? 0;
    // A figure that is typed is a measurement, not a floor.
    if (amounts[key] == null) unknown[key] = 1;
    else if (typed[key] == null) unknown[key] = logged.unknown[key];
  }
  return { totals, unknown, entries: logged.entries };
}
