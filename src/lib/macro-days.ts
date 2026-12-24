import { z } from "zod";

import { isValidDateString } from "@/lib/dates";

/**
 * A whole day's totals, typed in from another app. Null means "not typed",
 * and at least one figure has to be set or there is nothing to save.
 */
const figure = z.number().min(0).max(20_000).nullable().default(null);
const date = z.string().refine(isValidDateString, "Expected YYYY-MM-DD");

export const macroDaySchema = z
  .object({
    date,
    kcal: figure,
    proteinG: figure,
    carbsG: figure,
    fatG: figure,
  })
  .refine(
    (day) => [day.kcal, day.proteinG, day.carbsG, day.fatG].some((v) => v != null),
    "Type at least one of the four numbers",
  );
export type MacroDayInput = z.infer<typeof macroDaySchema>;

export const macroDayDeleteSchema = z.object({ date });
