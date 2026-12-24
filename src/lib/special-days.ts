import { z } from "zod";
import { daysInMonth, diffDays, isValidDateString, parseDateString, type DateString } from "./dates";

export const specialDaySchema = z
  .object({
    id: z.string().uuid().optional(),
    kind: z.enum(["birthday", "anniversary"]),
    name: z.string().trim().min(1).max(100),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    year: z.number().int().min(1900).max(2200).nullable().default(null),
  })
  // Feb 29 is valid (a leap-day birthday); Apr 31 is not.
  .refine((v) => v.day <= daysInMonth(2024, v.month), { message: "That month doesn't have that many days", path: ["day"] });

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The next date on or after `today` this month/day falls on. A Feb 29 day lands
 * on Feb 28 in common years (the day people actually mark it).
 */
export function nextOccurrence(month: number, day: number, today: DateString): DateString {
  const year = parseDateString(today).year;
  const on = (y: number): DateString => {
    const d = month === 2 && day === 29 && daysInMonth(y, 2) === 28 ? 28 : day;
    return `${y}-${pad(month)}-${pad(d)}`;
  };
  const thisYear = on(year);
  return isValidDateString(thisYear) && thisYear >= today ? thisYear : on(year + 1);
}

/** Days until the next one (0 = today) and the age/years it marks, when a year is known. */
export function upcoming(sd: { month: number; day: number; year: number | null }, today: DateString) {
  const date = nextOccurrence(sd.month, sd.day, today);
  return { date, inDays: diffDays(date, today), turns: sd.year ? parseDateString(date).year - sd.year : null };
}

