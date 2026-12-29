/**
 * Thin wrapper over `rrule`.
 *
 * Recurring tasks and events store an RRULE string and materialise **only the
 * next instance on completion**, so `nextOccurrence` is the hot path; nothing
 * ever expands an unbounded series into the database.
 *
 * Timezone note: `rrule` represents occurrences as `Date` objects whose *UTC*
 * fields carry the intended wall-clock values (a floating local time). This
 * module keeps that convention on the `Date` API and offers `*Date` variants
 * that hand back 'YYYY-MM-DD' strings read with UTC getters, so a recurrence
 * never lands on the wrong calendar day for users west of UTC.
 */
import { RRule, RRuleSet, rrulestr } from "rrule";

import { addDays, addMonths, type DateString, endOfMonth, minDate, parseDateString, startOfMonth, toUTCDateString } from "./dates";

export type RecurrenceOptions = {
  /**
   * Series start, used when the rule string carries no DTSTART. Without one,
   * `rrule` would default to "now", which makes results non-deterministic — so
   * we fall back to the reference date the caller passed instead.
   */
  dtstart?: Date | DateString;
};

/** A `Date` at UTC midnight of a calendar date — rrule's floating-time convention. */
export function dateStringToUTCDate(date: DateString): Date {
  const { year, month, day } = parseDateString(date);
  return new Date(Date.UTC(year, month - 1, day));
}

/** The last representable instant of a calendar date, in UTC terms. */
function endOfDayUTC(date: DateString): Date {
  const { year, month, day } = parseDateString(date);
  return new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
}

/**
 * A `Date` carries instant semantics and is used as given. A `DateString`
 * carries *whole day* semantics, so it widens to the day's boundary — which
 * end depends on whether it is an inclusive start or an exclusive "after".
 */
function toDayStart(value: Date | DateString): Date {
  return value instanceof Date ? value : dateStringToUTCDate(value);
}

function toDayEnd(value: Date | DateString): Date {
  return value instanceof Date ? value : endOfDayUTC(value);
}

const HAS_DTSTART = /DTSTART/i;

function buildRule(rruleString: string, fallbackStart?: Date): RRule | RRuleSet {
  if (typeof rruleString !== "string" || rruleString.trim() === "") {
    throw new RangeError("An RRULE string is required");
  }
  const text = rruleString.trim();
  const options = HAS_DTSTART.test(text) ? {} : { dtstart: fallbackStart ?? null };
  return rrulestr(text, options);
}

/** Does this string parse as a recurrence rule? */
export function isValidRrule(rruleString: string): boolean {
  try {
    buildRule(rruleString, new Date(Date.UTC(2000, 0, 1)));
    return true;
  } catch {
    return false;
  }
}

/**
 * The first occurrence strictly after `after`.
 *
 * Returns `null` when the series is exhausted — a COUNT that has run out or an
 * UNTIL in the past — which is the signal to stop materialising instances.
 */
export function nextOccurrence(
  rruleString: string,
  after: Date | DateString = new Date(),
  options: RecurrenceOptions = {},
): Date | null {
  // A date string means "after this whole day", so a rule with a time-of-day
  // DTSTART cannot resolve back onto the day the task was just completed.
  const reference = toDayEnd(after);
  const rule = buildRule(
    rruleString,
    options.dtstart ? toDayStart(options.dtstart) : toDayStart(after),
  );
  return rule.after(reference, false);
}

/** `nextOccurrence` as a calendar date string. */
export function nextOccurrenceDate(
  rruleString: string,
  after: Date | DateString = new Date(),
  options: RecurrenceOptions = {},
): DateString | null {
  const next = nextOccurrence(rruleString, after, options);
  return next ? toUTCDateString(next) : null;
}

/** Every occurrence in `[from, to]`, inclusive of both endpoints. */
export function expandBetween(
  rruleString: string,
  from: Date | DateString,
  to: Date | DateString,
  options: RecurrenceOptions = {},
): Date[] {
  const start = toDayStart(from);
  const end = toDayEnd(to);
  const rule = buildRule(rruleString, options.dtstart ? toDayStart(options.dtstart) : start);
  if (end < start) return [];
  return rule.between(start, end, true);
}

/** `expandBetween` as calendar date strings, de-duplicated. */
export function expandBetweenDates(
  rruleString: string,
  from: Date | DateString,
  to: Date | DateString,
  options: RecurrenceOptions = {},
): DateString[] {
  const seen = new Set<DateString>();
  for (const date of expandBetween(rruleString, from, to, options)) {
    seen.add(toUTCDateString(date));
  }
  return [...seen];
}

/**
 * The instance to create when a recurring task is completed.
 * `null` means the series is finished and no successor should be written.
 */
export function nextInstanceAfterCompletion(
  rruleString: string,
  completedOn: Date | DateString,
  options: RecurrenceOptions & { /** The day of the month it is really for, when a short month moved it: 31 for one now on 28 February. */ monthDay?: number } = {},
): DateString | null {
  // The standard skips months without the day; a person paying on the 31st means the last day.
  if (rruleString.trim() === "FREQ=MONTHLY" && !options.dtstart) {
    const on = typeof completedOn === "string" ? completedOn : toUTCDateString(completedOn);
    const last = endOfMonth(addMonths(startOfMonth(on), 1)), day = Math.max(options.monthDay ?? 0, parseDateString(on).day);
    return minDate(last, addDays(startOfMonth(last), (on === endOfMonth(on) ? day : parseDateString(on).day) - 1));
  }
  return nextOccurrenceDate(rruleString, completedOn, options);
}

/** Human-readable summary for the UI ("every week on Monday"). `null` if unavailable. */
export function describeRule(rruleString: string): string | null {
  try {
    const rule = buildRule(rruleString, new Date(Date.UTC(2000, 0, 1)));
    if (rule instanceof RRuleSet) {
      const first = rule.rrules()[0];
      return first ? first.toText() : null;
    }
    return rule.toText();
  } catch {
    return null;
  }
}
