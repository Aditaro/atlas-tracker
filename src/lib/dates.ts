/**
 * Pure calendar-date helpers for 'YYYY-MM-DD' strings.
 *
 * Everything in the app that reasons about *days* (habits, streaks, goals,
 * challenges) uses these instead of `Date`. The reason is the classic bug:
 *
 *   new Date('2024-03-10')            // parsed as UTC midnight
 *   new Date('2024-03-10').getDay()   // Saturday in every timezone west of UTC
 *
 * A calendar date has no instant attached to it, so we never turn one into a
 * `Date`. All arithmetic here is integer math on the proleptic Gregorian
 * calendar (Howard Hinnant's days_from_civil / civil_from_days), which makes it
 * completely independent of the host timezone, DST, and leap seconds.
 *
 * No imports, no side effects, no `Date` — except in the clearly-named
 * `todayLocal()` / `toDateString()` helpers that deliberately read the clock.
 */

/** A calendar date in 'YYYY-MM-DD' form. */
/**
 * One fixed format, never `undefined` ("whatever this machine uses"): the server and the phone's
 * window have different defaults, and React throws a page away when their text disagrees.
 */
export const LOCALE = "en-IN";

export type DateString = string;

export type CivilDate = { year: number; month: number; day: number };

const DATE_RE = /^(-?\d{4,})-(\d{2})-(\d{2})$/;

/** Days from 1970-01-01 for a civil (proleptic Gregorian) date. */
export function daysFromCivil(year: number, month: number, day: number): number {
  const y = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(y / 400);
  const yoe = y - era * 400; // [0, 399]
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Inverse of {@link daysFromCivil}. */
export function civilFromDays(epochDay: number): CivilDate {
  const z = epochDay + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097; // [0, 146096]
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  return { year: y + (month <= 2 ? 1 : 0), month, day };
}

function pad(n: number, width: number): string {
  const s = Math.abs(n).toString().padStart(width, "0");
  return n < 0 ? `-${s}` : s;
}

/** Format a civil date as 'YYYY-MM-DD'. */
export function formatCivil({ year, month, day }: CivilDate): DateString {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** Parse 'YYYY-MM-DD' into its parts. Throws on anything else. */
export function parseDateString(date: DateString): CivilDate {
  const m = DATE_RE.exec(date);
  if (!m) throw new RangeError(`Invalid date string: ${JSON.stringify(date)}`);
  const civil = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  if (civil.month < 1 || civil.month > 12 || civil.day < 1 || civil.day > 31) {
    throw new RangeError(`Invalid date string: ${JSON.stringify(date)}`);
  }
  // Round-trip catches 2024-02-30, 2023-02-29, 2024-04-31, ...
  if (formatCivil(civilFromDays(daysFromCivil(civil.year, civil.month, civil.day))) !== date) {
    throw new RangeError(`Invalid date string: ${JSON.stringify(date)}`);
  }
  return civil;
}

export function isValidDateString(date: unknown): date is DateString {
  if (typeof date !== "string") return false;
  try {
    parseDateString(date);
    return true;
  } catch {
    return false;
  }
}

/** Day number since the epoch for a 'YYYY-MM-DD' string. */
export function toEpochDay(date: DateString): number {
  const { year, month, day } = parseDateString(date);
  return daysFromCivil(year, month, day);
}

/** Inverse of {@link toEpochDay}. */
export function fromEpochDay(epochDay: number): DateString {
  return formatCivil(civilFromDays(epochDay));
}

/** Shift a calendar date by whole days. Never crosses a UTC boundary. */
export function addDays(date: DateString, days: number): DateString {
  return fromEpochDay(toEpochDay(date) + days);
}

/** `a - b`, in whole days. */
export function diffDays(a: DateString, b: DateString): number {
  return toEpochDay(a) - toEpochDay(b);
}

/** -1 / 0 / 1, matching `Array.prototype.sort` expectations. */
export function compareDates(a: DateString, b: DateString): number {
  const da = toEpochDay(a);
  const db = toEpochDay(b);
  return da < db ? -1 : da > db ? 1 : 0;
}

export function minDate(a: DateString, b: DateString): DateString {
  return compareDates(a, b) <= 0 ? a : b;
}

export function maxDate(a: DateString, b: DateString): DateString {
  return compareDates(a, b) >= 0 ? a : b;
}

export function isBefore(a: DateString, b: DateString): boolean {
  return compareDates(a, b) < 0;
}

export function isAfter(a: DateString, b: DateString): boolean {
  return compareDates(a, b) > 0;
}

/** 0 = Sunday … 6 = Saturday. Purely arithmetic — no `Date`, no timezone. */
export function dayOfWeek(date: DateString): number {
  const n = toEpochDay(date);
  // 1970-01-01 was a Thursday (4).
  return ((n % 7) + 11) % 7;
}

export const WEEKDAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export type WeekdayName = (typeof WEEKDAY_NAMES)[number];

export function weekdayName(date: DateString): WeekdayName {
  return WEEKDAY_NAMES[dayOfWeek(date)];
}
/** The same to read: "Friday". The names above are what other code matches on. */
export const weekdayTitle = (date: DateString) => { const name = weekdayName(date); return name[0].toUpperCase() + name.slice(1); };

/**
 * First day of the week containing `date`.
 * @param weekStartsOn 0 = Sunday, 1 = Monday (default, matching ISO weeks).
 */
export function startOfWeek(date: DateString, weekStartsOn = 1): DateString {
  const shift = (((dayOfWeek(date) - weekStartsOn) % 7) + 7) % 7;
  return addDays(date, -shift);
}

export function endOfWeek(date: DateString, weekStartsOn = 1): DateString {
  return addDays(startOfWeek(date, weekStartsOn), 6);
}

/* ------------------------------------------------------------------ months */

/** First day of the month containing `date`. */
export function startOfMonth(date: DateString): DateString {
  const { year, month } = parseDateString(date);
  return formatCivil({ year, month, day: 1 });
}

/**
 * Last day of the month containing `date`.
 *
 * Found as "the day before the first of next month" rather than from a table
 * of month lengths, so February is right in every leap year without a rule
 * about centuries living in two places.
 */
export function endOfMonth(date: DateString): DateString {
  return addDays(startOfMonth(addMonths(date, 1)), -1);
}

/**
 * Shift by whole months, clamping the day rather than overflowing.
 *
 * 31 January minus one month is 31 December, and plus one month is 28 or 29
 * February — never 2 or 3 March. `Date.setMonth` overflows instead, which is
 * how a month picker silently skips February.
 */
export function addMonths(date: DateString, months: number): DateString {
  const { year, month, day } = parseDateString(date);
  const total = year * 12 + (month - 1) + months;
  const nextYear = Math.floor(total / 12);
  const nextMonth = total - nextYear * 12 + 1;
  const lastDay = daysInMonth(nextYear, nextMonth);
  return formatCivil({
    year: nextYear,
    month: nextMonth,
    day: day < lastDay ? day : lastDay,
  });
}

/** Days in a given month. Proleptic Gregorian, so 1900 has 28 and 2000 has 29. */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/** `true` when both dates fall in the same calendar month. */
export function isSameMonth(a: DateString, b: DateString): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/**
 * "August" within the current year, "August 2025" outside it.
 *
 * A month header only needs the year when the year is in question; printing it
 * always makes every header longer to earn the rare case.
 */
export function monthLabel(
  date: DateString,
  { relativeTo }: { relativeTo?: DateString } = {},
): string {
  const { year, month } = parseDateString(date);
  const name = MONTH_NAMES[month - 1];
  if (relativeTo && parseDateString(relativeTo).year === year) return name;
  return `${name} ${year}`;
}

/** "14 Aug", or "14 Aug 2025" when the year differs from `relativeTo`. */
export function shortDate(
  date: DateString,
  { relativeTo }: { relativeTo?: DateString } = {},
): string {
  const { year, month, day } = parseDateString(date);
  const name = MONTH_NAMES[month - 1].slice(0, 3);
  if (relativeTo && parseDateString(relativeTo).year !== year) {
    return `${day} ${name} ${year}`;
  }
  return `${day} ${name}`;
}

/** A title that is only a date, as journal entries have, in words: "14 Aug 2025". Any other title is left as it is. */
export function dateTitle(title: string): string {
  return isValidDateString(title) ? `${shortDate(title)} ${title.slice(0, 4)}` : title;
}

/** Inclusive list of dates from `from` to `to`. Empty when `to < from`. */
export function eachDay(from: DateString, to: DateString): DateString[] {
  const start = toEpochDay(from);
  const end = toEpochDay(to);
  if (end < start) return [];
  const out: DateString[] = new Array(end - start + 1);
  for (let i = 0; i <= end - start; i++) out[i] = fromEpochDay(start + i);
  return out;
}

/** Today in the *host's local* timezone, as a calendar date. */
export function todayLocal(now: Date = new Date()): DateString {
  return toDateString(now);
}

/** The local calendar date an instant falls on. */
export function toDateString(instant: Date): DateString {
  return formatCivil({
    year: instant.getFullYear(),
    month: instant.getMonth() + 1,
    day: instant.getDate(),
  });
}

/** The UTC calendar date an instant falls on (rrule works in UTC terms). */
export function toUTCDateString(instant: Date): DateString {
  return formatCivil({
    year: instant.getUTCFullYear(),
    month: instant.getUTCMonth() + 1,
    day: instant.getUTCDate(),
  });
}
