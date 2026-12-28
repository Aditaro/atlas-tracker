import { z } from "zod";
import { daysInMonth, diffDays, formatCivil, isValidDateString, parseDateString, type DateString } from "./dates";

export const specialDaySchema = z
  .object({
    id: z.string().uuid().optional(),
    kind: z.enum(["birthday", "anniversary"]),
    name: z.string().trim().min(1, "Type a name").max(100, "That name is too long"),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    year: z.number().int().min(1900, "Use a year from 1900 on").max(2200, "Check the year").nullable().default(null),
  })
  // Feb 29 is valid (a leap-day birthday); Apr 31 is not.
  .refine((v) => v.day <= daysInMonth(2024, v.month), { message: "That month doesn't have that many days", path: ["day"] })
  .refine((v) => v.year === null || v.day <= daysInMonth(v.year, v.month), { message: "That year doesn't have that day", path: ["year"] });

type MonthDayYear = { month: number; day: number; year: number | null };

/** The one check the form and the server share. `today` is the person's own, so it can't live in the schema. */
export function checkSpecialDay(input: unknown, today: DateString): { data: z.infer<typeof specialDaySchema> } | { error: string } {
  const parsed = specialDaySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { kind, month, day, year } = parsed.data;
  if (kind === "birthday" && year !== null && formatCivil({ year, month, day }) > today) return { error: "That birthday is still to come. Check the year." };
  return { data: parsed.data };
}

/** What the date box shows for a saved one. With no year, the latest year that has the day: 29 February needs a leap year. */
export function toDateBox({ month, day, year }: MonthDayYear, today: DateString): DateString {
  let y = year ?? parseDateString(today).year;
  if (year === null) while (day > daysInMonth(y, month)) y--;
  const date = formatCivil({ year: y, month, day });
  return isValidDateString(date) ? date : ""; // an old one may hold 29 February of a year without it
}

/** What to keep of the date box. */
export function fromDateBox(date: DateString, yearKnown: boolean): MonthDayYear {
  const { year, month, day } = parseDateString(date);
  return { month, day, year: yearKnown ? year : null };
}

/**
 * The next date on or after `today` this month/day falls on. A Feb 29 day lands
 * on Feb 28 in common years (the day people actually mark it).
 */
export function nextOccurrence(month: number, day: number, today: DateString): DateString {
  const year = parseDateString(today).year;
  const on = (y: number): DateString => {
    const d = month === 2 && day === 29 && daysInMonth(y, 2) === 28 ? 28 : day;
    return formatCivil({ year: y, month, day: d });
  };
  const thisYear = on(year);
  return isValidDateString(thisYear) && thisYear >= today ? thisYear : on(year + 1);
}

/** Days until the next one (0 = today) and the age/years it marks, when a year is known. */
export function upcoming(sd: MonthDayYear, today: DateString) {
  const date = nextOccurrence(sd.month, sd.day, today);
  const turns = sd.year === null ? 0 : parseDateString(date).year - sd.year;
  return { date, inDays: diffDays(date, today), turns: turns > 0 ? turns : null }; // a wedding still to come has no count
}
