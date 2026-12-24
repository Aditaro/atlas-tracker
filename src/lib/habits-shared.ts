import { z } from "zod";
import { BREAK_MODES } from "@/lib/break-habits";
import { isValidDateString, LOCALE } from "@/lib/dates";
import { AREA_KEYS } from "@/lib/progress";
import type { HabitSchedule } from "@/lib/streaks";
import type { BreakHabitMode } from "@/lib/break-habits";
import type { Area } from "@/lib/progress";

/**
 * The habit form's shape, shared by the client form and the API handlers so
 * validation can't drift between them.
 */

export const DIFFICULTIES = ["trivial", "easy", "medium", "hard"] as const;
export const HABIT_KINDS = ["build", "break"] as const;

/** XP per completion, so the form can show what a choice is worth. */
export const DIFFICULTY_XP: Record<(typeof DIFFICULTIES)[number], number> = {
  trivial: 3,
  easy: 10,
  medium: 15,
  hard: 20,
};

export const scheduleSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("daily") }),
  z.object({
    kind: z.literal("weekdays"),
    // 0 = Sunday. At least one day, or the habit is never scheduled.
    weekdays: z.array(z.number().int().min(0).max(6)).min(1),
  }),
  z.object({
    kind: z.literal("times_per_week"),
    timesPerWeek: z.number().int().min(1).max(7),
    weekStartsOn: z.number().int().min(0).max(6).optional(),
  }),
]);

export const habitInputSchema = z
  .object({
    name: z.string().trim().min(1, "Give it a name").max(80),
    description: z.string().trim().max(500).optional().nullable(),
    kind: z.enum(HABIT_KINDS).default("build"),
    breakMode: z.enum(BREAK_MODES).optional().nullable(),
    dailyCap: z.number().int().min(1).max(100_000).optional().nullable(),
    schedule: scheduleSchema,
    /** Free text: "minutes", "pages", "glasses". Null = a plain yes/no habit. */
    unit: z.string().trim().max(24).optional().nullable(),
    /** What a day must reach to count. 1 for a plain check-off. */
    targetValue: z.number().min(0.001).max(100_000).default(1),
    difficulty: z.enum(DIFFICULTIES).default("medium"),
    /** Which side of life it builds. Left out, it is guessed from the name. */
    area: z.enum(AREA_KEYS).optional(),
  })
  .superRefine((habit, ctx) => {
    if (habit.kind !== "break") return;
    if (!habit.breakMode) {
      ctx.addIssue({
        code: "custom",
        path: ["breakMode"],
        message: "Choose quit or limit",
      });
    }
    if (habit.breakMode === "limit" && habit.dailyCap == null) {
      ctx.addIssue({
        code: "custom",
        path: ["dailyCap"],
        message: "Set a daily cap",
      });
    }
  });

export const slipInputSchema = z.object({
  /** Client-generated primary key makes a retry the same write. */
  id: z.string().uuid(),
  habitId: z.string().uuid(),
  date: z.string().refine(isValidDateString, "Expected YYYY-MM-DD"),
  note: z.string().trim().min(1, "Add a short reflection").max(2_000),
  trigger: z.string().trim().max(200).optional().nullable(),
  mood: z.string().trim().max(100).optional().nullable(),
});

export type HabitInput = z.infer<typeof habitInputSchema>;
export type SlipInput = z.infer<typeof slipInputSchema>;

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
  /** Let off today: not done, and not missed either. */
  resting: boolean;
  /**
   * For N-times-per-week habits: how the current week is going. A weekly
   * quota habit can be logged today and still have a zero streak — no week has
   * been completed yet — so the quota is the number worth showing.
   */
  weekProgress?: { done: number; target: number };
};
