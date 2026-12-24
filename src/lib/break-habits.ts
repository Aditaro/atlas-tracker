import {
  diffDays,
  eachDay,
  isAfter,
  isBefore,
  type DateString,
} from "./dates";

export const BREAK_MODES = ["quit", "limit"] as const;
export type BreakHabitMode = (typeof BREAK_MODES)[number];

export type BreakHabitStats = {
  currentCleanStreak: number;
  daysSinceLastSlip: number | null;
  bestStreak: number;
  todayCount: number;
  dailyCap: number | null;
};

export function computeBreakHabitStats(
  {
    mode,
    dailyCap,
    startDate,
    today,
  }: {
    mode: BreakHabitMode;
    dailyCap?: number | null;
    startDate: DateString;
    today: DateString;
  },
  slips: readonly { date: DateString }[],
): BreakHabitStats {
  const cap = mode === "limit" ? (dailyCap ?? null) : null;
  if (mode === "limit" && (!Number.isInteger(cap) || (cap ?? 0) < 1)) {
    throw new RangeError("A limit habit needs a positive integer daily cap");
  }

  const countByDate = new Map<DateString, number>();
  let lastSlip: DateString | null = null;
  for (const slip of slips) {
    if (isBefore(slip.date, startDate) || isAfter(slip.date, today)) continue;
    countByDate.set(slip.date, (countByDate.get(slip.date) ?? 0) + 1);
    if (!lastSlip || slip.date > lastSlip) lastSlip = slip.date;
  }

  // Only finished days grow a clean streak. Today still resets it immediately
  // when a quit slip arrives or a limit is exceeded.
  let currentCleanStreak = 0;
  let bestStreak = 0;
  if (!isAfter(startDate, today)) {
    for (const date of eachDay(startDate, today)) {
      const count = countByDate.get(date) ?? 0;
      // Quit: any occurrence breaks the day. Limit: the day holds while the
      // count stays within the cap, so "max 2 a day" is not reset by one or two.
      const clean = cap === null ? count === 0 : count <= cap;
      if (!clean) currentCleanStreak = 0;
      else if (date !== today) {
        currentCleanStreak++;
        bestStreak = Math.max(bestStreak, currentCleanStreak);
      }
    }
  }

  return {
    currentCleanStreak,
    daysSinceLastSlip: lastSlip ? diffDays(today, lastSlip) : null,
    bestStreak,
    todayCount: countByDate.get(today) ?? 0,
    dailyCap: cap,
  };
}
