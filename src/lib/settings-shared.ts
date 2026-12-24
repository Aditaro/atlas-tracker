/** Browser-portable validation shared by Settings and its route handler. */
import { z } from "zod";

import { STORAGE_DAYS } from "@/lib/storage";

export const APP_THEMES = ["system", "light", "dark"] as const;
export type AppTheme = (typeof APP_THEMES)[number];

function isTimeZone(value: string) {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const updateSettingsSchema = z.object({
  name: z.string().trim().max(100).nullable(),
  timezone: z.string().trim().min(1).max(100).refine(isTimeZone, "Choose a valid time zone"),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code"),
  theme: z.enum(APP_THEMES),
  weekStartsOn: z.number().int().min(0).max(6),
  storageDays: z.number().int().refine(
    (value) => (STORAGE_DAYS as readonly number[]).includes(value),
    "Choose how long finished things stay",
  ).optional(),
});
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
