import "server-only";

import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { foodEntries, foods, macroDays, nutritionTargets } from "@/db/schema";
import { addDays, type DateString } from "@/lib/dates";
import {
  dayAmounts,
  hitGoal,
  NUTRIENTS,
  sumEntries,
  withTypedDay,
  type DayTotals,
  type FoodNutrition,
  type NutrientKey,
  type Targets,
  type TypedDay,
} from "@/lib/nutrition/macros";

/** Everything the food screens read. One batched query per screen, never N. */

export type FoodRow = FoodNutrition & {
  id: string;
  name: string;
  brand: string | null;
  notes: string | null;
  archived: boolean;
};

export type EntryRow = {
  id: string;
  date: DateString;
  amount: number;
  note: string | null;
  food: FoodRow;
};

export type FoodDay = {
  date: DateString;
  entries: EntryRow[];
  totals: DayTotals;
  targets: Targets;
};

const asFood = (row: typeof foods.$inferSelect): FoodRow => ({
  id: row.id,
  name: row.name,
  brand: row.brand,
  notes: row.notes,
  archived: row.archived,
  servingSize: row.servingSize,
  servingUnit: row.servingUnit,
  kcal: row.kcal,
  proteinG: row.proteinG,
  carbsG: row.carbsG,
  fatG: row.fatG,
  fibreG: row.fibreG,
  sugarG: row.sugarG,
});

/** Typed-in days in a window, by date. One query however many days. */
export async function getTypedDays(
  userId: string,
  from: DateString,
  to: DateString,
): Promise<Map<DateString, TypedDay>> {
  const rows = await db
    .select()
    .from(macroDays)
    .where(
      and(
        eq(macroDays.userId, userId),
        gte(macroDays.date, from),
        lte(macroDays.date, to),
      ),
    );
  return new Map(
    rows.map((row) => [
      row.date,
      { kcal: row.kcal, proteinG: row.proteinG, carbsG: row.carbsG, fatG: row.fatG },
    ]),
  );
}

export async function getTargets(userId: string): Promise<Targets> {
  const [row] = await db
    .select()
    .from(nutritionTargets)
    .where(eq(nutritionTargets.userId, userId))
    .limit(1);

  if (!row) return {};
  return {
    kcal: row.kcal,
    proteinG: row.proteinG,
    carbsG: row.carbsG,
    fatG: row.fatG,
    fibreG: row.fibreG,
    sugarG: row.sugarG,
  };
}

/** One day: what you ate, what it added up to, and what you were aiming at. */
export async function getFoodDay(
  userId: string,
  date: DateString,
): Promise<FoodDay> {
  const [rows, targets, typed] = await Promise.all([
    db
      .select({ entry: foodEntries, food: foods })
      .from(foodEntries)
      .innerJoin(foods, eq(foods.id, foodEntries.foodId))
      .where(and(eq(foodEntries.userId, userId), eq(foodEntries.date, date)))
      // Newest first: the thing you just logged should be at the top.
      .orderBy(desc(foodEntries.createdAt)),
    getTargets(userId),
    getTypedDays(userId, date, date),
  ]);

  const entries: EntryRow[] = rows.map(({ entry, food }) => ({
    id: entry.id,
    date: entry.date,
    amount: entry.amount,
    note: entry.note,
    food: asFood(food),
  }));

  return {
    date,
    entries,
    // A typed-in day replaces the logged sum, field by field.
    totals: withTypedDay(
      sumEntries(entries.map((entry) => ({ food: entry.food, amount: entry.amount }))),
      typed.get(date) ?? null,
    ),
    targets,
  };
}

/** Your food list. Archived ones only when asked for. */
export async function getFoods(
  userId: string,
  { includeArchived = false, search }: { includeArchived?: boolean; search?: string } = {},
): Promise<FoodRow[]> {
  const conditions = [eq(foods.userId, userId)];
  if (!includeArchived) conditions.push(eq(foods.archived, false));
  if (search?.trim()) {
    conditions.push(sql`${foods.name} ilike ${`%${search.trim()}%`}`);
  }

  const rows = await db
    .select()
    .from(foods)
    .where(and(...conditions))
    .orderBy(asc(foods.archived), asc(foods.sort), asc(foods.name));

  return rows.map(asFood);
}

/** One owned food for the edit screen. Keeps page components out of the DB. */
export async function getFood(userId: string, id: string): Promise<FoodRow | null> {
  const [row] = await db
    .select()
    .from(foods)
    .where(and(eq(foods.id, id), eq(foods.userId, userId)))
    .limit(1);
  return row ? asFood(row) : null;
}

/**
 * The foods you actually reach for, most-logged first.
 *
 * The whole reason a personal list beats a database: after a fortnight, the
 * top of this list is most of what you eat, and logging becomes two taps.
 * Same insight as prefilling a workout from last time.
 */
export async function getFrequentFoods(
  userId: string,
  today: DateString,
  { days = 30, limit = 8 }: { days?: number; limit?: number } = {},
): Promise<(FoodRow & { uses: number; lastAmount: number })[]> {
  const rows = await db
    .select({
      food: foods,
      uses: sql<number>`count(*)::int`,
      // What you had last time — the amount the quick-add should offer.
      lastAmount: sql<number>`(array_agg(${foodEntries.amount} order by ${foodEntries.date} desc, ${foodEntries.createdAt} desc))[1]::float`,
    })
    .from(foodEntries)
    .innerJoin(foods, eq(foods.id, foodEntries.foodId))
    .where(
      and(
        eq(foodEntries.userId, userId),
        eq(foods.archived, false),
        gte(foodEntries.date, addDays(today, -days)),
      ),
    )
    .groupBy(foods.id)
    .orderBy(desc(sql`count(*)`), asc(foods.name))
    .limit(limit);

  return rows.map((row) => ({
    ...asFood(row.food),
    uses: row.uses,
    lastAmount: row.lastAmount,
  }));
}

/** Daily calorie totals over a window, for the trend on /food. */
export async function getDailyKcal(
  userId: string,
  today: DateString,
  days = 14,
): Promise<{ date: DateString; kcal: number }[]> {
  const rows = await db
    .select({
      date: foodEntries.date,
      kcal: sql<number>`coalesce(sum(
        ${foods.kcal} * ${foodEntries.amount} / nullif(${foods.servingSize}, 0)
      ), 0)::float`,
    })
    .from(foodEntries)
    .innerJoin(foods, eq(foods.id, foodEntries.foodId))
    .where(
      and(
        eq(foodEntries.userId, userId),
        gte(foodEntries.date, addDays(today, -(days - 1))),
      ),
    )
    .groupBy(foodEntries.date)
    .orderBy(asc(foodEntries.date));

  return rows.map((row) => ({ date: row.date, kcal: Math.round(row.kcal) }));
}

/**
 * What you have actually been eating, per nutrient.
 *
 * Averaged over days that had ANY logging — including a day you logged one
 * coffee, but not the days you logged nothing, which would drag every number
 * toward zero and make the average describe your tracking rather than your
 * diet.
 *
 * This exists so a target can be set against your own past. "You've averaged
 * 2,180" is a fact about you; "recommended 2,000" is a fact about nobody.
 */
export async function getNutritionAverages(
  userId: string,
  today: DateString,
  days = 14,
): Promise<{
  averages: Partial<Record<NutrientKey, number>>;
  /** Fields some logged food had no figure for — the average is a floor. */
  incomplete: Partial<Record<NutrientKey, boolean>>;
  daysLogged: number;
}> {
  const from = addDays(today, -(days - 1));
  const [rows, typed] = await Promise.all([
    db
      .select({ entry: foodEntries, food: foods })
      .from(foodEntries)
      .innerJoin(foods, eq(foods.id, foodEntries.foodId))
      .where(
        and(eq(foodEntries.userId, userId), gte(foodEntries.date, from)),
      ),
    getTypedDays(userId, from, today),
  ]);

  const byDate = new Map<string, { food: FoodRow; amount: number }[]>();
  for (const { entry, food } of rows) {
    const list = byDate.get(entry.date) ?? [];
    list.push({ food: asFood(food), amount: entry.amount });
    byDate.set(entry.date, list);
  }
  // A typed-in day counts as a logged day even with no foods against it.
  const dates = new Set([...byDate.keys(), ...typed.keys()]);

  const daysLogged = dates.size;
  if (daysLogged === 0) return { averages: {}, incomplete: {}, daysLogged: 0 };

  const totals: Partial<Record<NutrientKey, number>> = {};
  const incomplete: Partial<Record<NutrientKey, boolean>> = {};
  for (const date of dates) {
    const day = withTypedDay(sumEntries(byDate.get(date) ?? []), typed.get(date) ?? null);
    for (const key of NUTRIENTS) {
      totals[key] = (totals[key] ?? 0) + day.totals[key];
      // Carried through rather than discarded: an average built from days that
      // were themselves floors is a floor, and the targets screen offers it as
      // a one-tap answer.
      if (day.unknown[key] > 0) incomplete[key] = true;
    }
  }

  const averages: Partial<Record<NutrientKey, number>> = {};
  for (const key of NUTRIENTS) {
    averages[key] = Math.round(((totals[key] ?? 0) / daysLogged) * 10) / 10;
  }
  return { averages, incomplete, daysLogged };
}

export type MacroGoal = "kcal" | "proteinG" | "carbsG" | "fatG";
const GOALS: readonly MacroGoal[] = ["kcal", "proteinG", "carbsG", "fatG"];

export type MacroWeekDay = {
  date: DateString;
  /** Typed in from another app, rather than (or as well as) logged foods. */
  typed: boolean;
  /** Null where nothing is known for that nutrient. */
  totals: Record<MacroGoal, number | null>;
  hit: Record<MacroGoal, boolean | null>;
  /** Over the nutrients that have both a target and an amount. Null when there are none. */
  allHit: boolean | null;
};

/** The last seven days against your targets, oldest first. Three queries however many days. */
export async function getMacroWeek(
  userId: string,
  today: DateString,
): Promise<MacroWeekDay[]> {
  const from = addDays(today, -6);
  const [rows, typed, targets] = await Promise.all([
    db
      .select({ entry: foodEntries, food: foods })
      .from(foodEntries)
      .innerJoin(foods, eq(foods.id, foodEntries.foodId))
      .where(
        and(
          eq(foodEntries.userId, userId),
          gte(foodEntries.date, from),
          lte(foodEntries.date, today),
        ),
      ),
    getTypedDays(userId, from, today),
    getTargets(userId),
  ]);

  const logged = new Map<DateString, { food: FoodNutrition; amount: number }[]>();
  for (const { entry, food } of rows) {
    const list = logged.get(entry.date) ?? [];
    list.push({ food: asFood(food), amount: entry.amount });
    logged.set(entry.date, list);
  }

  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i);
    const typedDay = typed.get(date) ?? null;
    const amounts = dayAmounts(sumEntries(logged.get(date) ?? []), typedDay);

    const hit = {} as Record<MacroGoal, boolean | null>;
    for (const key of GOALS) hit[key] = hitGoal(key, amounts[key], targets[key]);
    const judged = GOALS.filter((key) => targets[key] != null && amounts[key] != null);

    return {
      date,
      typed: typedDay !== null,
      totals: {
        kcal: amounts.kcal,
        proteinG: amounts.proteinG,
        carbsG: amounts.carbsG,
        fatG: amounts.fatG,
      },
      hit,
      allHit: judged.length > 0 ? judged.every((key) => hit[key]) : null,
    };
  });
}
