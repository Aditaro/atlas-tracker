import { LOCALE } from "@/lib/dates";
import type { DayCell, HabitSchedule } from "@/lib/streaks";
import type { BreakHabitMode } from "@/lib/break-habits";
import type { Area } from "@/lib/progress";

/** The habit form's shape, shared by the client form and the API handlers. What the handlers accept is in habit-schemas.ts. */

export const DIFFICULTIES = ["trivial", "easy", "medium", "hard"] as const;
export const HABIT_KINDS = ["build", "break"] as const;

/** XP per completion, so the form can show what a choice is worth. */
export const DIFFICULTY_XP: Record<(typeof DIFFICULTIES)[number], number> = {
  trivial: 3,
  easy: 10,
  medium: 15,
  hard: 20,
};

/*
 * The schedule TYPE lives in streaks.ts, which is the code that has to reason
 * about it; zod only validates input into that shape. Declaring it twice is
 * how the two drift — streaks.ts takes `readonly number[]`, and a second
 * definition would quietly diverge on mutability.
 */
export type { HabitSchedule };

export const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"] as const;

/** "8,000 / 10,000 steps". */
export function amountDone(value: number, target: number, unit: string | null): string {
  const n = (x: number) => x.toLocaleString(LOCALE, { maximumFractionDigits: 1 });
  return `${n(value)} / ${n(target)}${unit ? ` ${unit}` : ""}`;
}

const AMOUNT_IN_NAME = /(\d[\d,]*(?:\.\d+)?)(k?)\s+([a-z]+)\b/i;
const CLOCK_WORDS = new Set(["am", "pm"]);

/** "10k steps" → 10000 steps, "Read 10 pages" → 10 pages. Null when the name has no amount. */
export function amountInName(name: string): { value: number; unit: string } | null {
  const match = AMOUNT_IN_NAME.exec(name);
  if (!match) return null;
  const unit = match[3].toLowerCase();
  if (CLOCK_WORDS.has(unit) || unit.length > 24) return null;
  const value = Number(match[1].replace(/,/g, "")) * (match[2] ? 1000 : 1);
  if (!Number.isFinite(value) || value <= 0 || value > 100_000) return null;
  return { value, unit };
}

/** "Daily", "Mon, Wed, Fri", "4× a week" — one line for a list row. */
export function describeSchedule(schedule: HabitSchedule): string {
  if (schedule.kind === "daily") return "Daily";
  if (schedule.kind === "times_per_week") {
    return `${schedule.timesPerWeek}× a week`;
  }
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const days = [...schedule.weekdays].sort((a, b) => a - b);
  if (days.length === 7) return "Daily";
  if (days.length === 5 && days.every((d) => d >= 1 && d <= 5)) return "Weekdays";
  if (days.length === 2 && days.includes(0) && days.includes(6)) return "Weekends";
  return days.map((d) => names[d]).join(", ");
}

/** One day of a strip: kept, part of the amount, missed, or nothing asked of you (off, not begun, or not over yet). */
export type DayState = "done" | "part" | "missed" | "off";
export const dayState = (d: Pick<DayCell, "status" | "value">): DayState =>
  d.status === "completed" ? "done" : d.value > 0 ? "part" : d.status === "missed" ? "missed" : "off";

/** The last `n` days, oldest first. A habit younger than that starts with days off. */
export function lastDays(days: readonly DayCell[], n: number): DayState[] {
  const last = days.slice(-n).map(dayState);
  return [...Array.from({ length: n - last.length }, () => "off" as const), ...last];
}

/** A strip of days, in words. */
export function daysText(days: readonly DayState[]): string {
  const asked = days.filter((d) => d !== "off").length;
  return `Last seven days: ${asked ? `kept ${days.filter((d) => d === "done").length} of ${asked}` : "nothing yet"}`;
}

/** What the habit form holds. */
export type HabitFormValues = {
  id?: string;
  name: string;
  description?: string | null;
  kind: "build" | "break";
  breakMode: BreakHabitMode | null;
  dailyCap: number | null;
  schedule: HabitSchedule;
  unit?: string | null;
  targetValue: number;
  difficulty: (typeof DIFFICULTIES)[number];
  /** Left out, it is guessed from the name. */
  area?: Area;
};

/** One habit on today's list. */
export type HabitRowData = {
  id: string;
  name: string;
  /** When it happens: "After I brush my teeth". */
  cue?: string | null;
  /** 0..1. Binary habits are 0 or 1; measured ones fill proportionally. */
  progress: number;
  /** What today's value must reach to count. 1 for a plain check-off. */
  targetValue: number;
  currentStreak: number;
  longestStreak: number;
  /** "day" for daily habits, "week" for N-times-per-week ones. */
  streakUnit: "day" | "week";
  /** "steps", "pages". Null for a plain yes or no. */
  unit: string | null;
  /** Today's amount so far. */
  value: number;
  /** The six days before today, oldest first. Today is `progress`, so a tick shows at once. */
  week: DayState[];
  /** Let off today: not done, and not missed either. */
  resting: boolean;
  /** Asked for today: scheduled on this day, and not rested. */
  due: boolean;
  /**
   * For N-times-per-week habits: how the current week is going. A weekly
   * quota habit can be logged today and still have a zero streak — no week has
   * been completed yet — so the quota is the number worth showing.
   */
  weekProgress?: { done: number; target: number };
};
