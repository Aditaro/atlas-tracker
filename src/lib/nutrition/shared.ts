/**
 * shared.ts — the food module's wire shapes.
 *
 * One zod schema per payload, imported by both the client form and the route
 * handler, so validation cannot drift. Mirrors src/lib/habits-shared.ts.
 *
 * BROWSER-PORTABLE.
 */
import { z } from "zod";

import { isValidDateString } from "@/lib/dates";

/** Grams and kilocalories, matching `numeric(10,2)`. */
const nutrient = z.number().min(0).max(100_000);
/** Null means UNKNOWN and is a legal, meaningful answer. */
const optionalNutrient = nutrient.nullish();

export const foodInputSchema = z.object({
  name: z.string().trim().min(1, "Give it a name").max(120),
  brand: z.string().trim().max(80).optional().nullable(),
  /** The amount the figures describe. */
  servingSize: z.number().min(0.01).max(100_000).default(100),
  servingUnit: z.string().trim().min(1).max(16).default("g"),
  kcal: nutrient,
  proteinG: optionalNutrient,
  carbsG: optionalNutrient,
  fatG: optionalNutrient,
  fibreG: optionalNutrient,
  sugarG: optionalNutrient,
  notes: z.string().trim().max(500).optional().nullable(),
});
export type FoodInput = z.infer<typeof foodInputSchema>;

export const logEntrySchema = z.object({
  /** Client-generated so a replayed write lands on the same row. */
  id: z.string().uuid().optional(),
  foodId: z.string().uuid(),
  date: z.string().refine(isValidDateString, "Expected YYYY-MM-DD"),
  /** How much, in the food's own serving unit. */
  amount: z.number().min(0.01).max(100_000),
  note: z.string().trim().max(200).optional().nullable(),
});
export type LogEntryInput = z.infer<typeof logEntrySchema>;

export const targetsSchema = z.object({
  kcal: optionalNutrient,
  proteinG: optionalNutrient,
  carbsG: optionalNutrient,
  fatG: optionalNutrient,
  fibreG: optionalNutrient,
  sugarG: optionalNutrient,
});
export type TargetsInput = z.infer<typeof targetsSchema>;

/** "Chicken breast · Licious" — one line for a list row. */
export function describeFood(food: {
  name: string;
  brand?: string | null;
}): string {
  return food.brand ? `${food.name} · ${food.brand}` : food.name;
}

/** "per 100 g", "per piece" — how a food's figures should be read. */
export function describeServing(food: {
  servingSize: number;
  servingUnit: string;
}): string {
  return food.servingSize === 1
    ? `per ${food.servingUnit}`
    : `per ${food.servingSize} ${food.servingUnit}`;
}
