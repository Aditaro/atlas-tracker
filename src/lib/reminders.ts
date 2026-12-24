import { z } from "zod";

const REMINDER_KINDS = ["daily", "habit", "task", "money", "birthday", "streak", "goal", "challenge", "hobby", "measure"] as const;

/** Which field holds the thing a reminder is about. */
export const REMINDER_TARGETS = { habit: "habitId", task: "taskId", goal: "goalId", challenge: "challengeId", hobby: "hobbyId", measure: "seriesId" } as const;
export type TargetKind = keyof typeof REMINDER_TARGETS;

/** The ones Atlas works out by itself: switch on, pick a time, done. One of each. */
export const AUTOMATIC = {
  money: { label: "Money due today", detail: "Salary, bills, subscriptions and SIPs, on the day", time: "09:00" },
  birthday: { label: "Birthdays and anniversaries", detail: "On the day itself", time: "08:30" },
  streak: { label: "Keep your streak", detail: "Only if you haven't logged anything that day", time: "21:00" },
} as const;
export type AutomaticKind = keyof typeof AUTOMATIC;
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export const reminderInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    kind: z.enum(REMINDER_KINDS),
    habitId: z.string().uuid().optional(),
    taskId: z.string().uuid().optional(),
    goalId: z.string().uuid().optional(),
    challengeId: z.string().uuid().optional(),
    hobbyId: z.string().uuid().optional(),
    seriesId: z.string().uuid().optional(),
    /** 0 = Sunday. All seven is the same as none: every day. */
    weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).transform((days) => { const kept = [...new Set(days)].sort(); return kept.length === 7 ? undefined : kept; }).optional(),
    title: z.string().trim().min(1).max(120).optional(),
    timeOfDay: z.string().regex(TIME, "Use HH:MM"),
  })
  .refine(
    // Exactly the one target its kind calls for, and words for a free-text nudge.
    (v) => (Object.keys(REMINDER_TARGETS) as TargetKind[]).every((k) => (v.kind === k) === !!v[REMINDER_TARGETS[k]]) && (v.kind !== "daily" || !!v.title),
    { message: "Say what to remind you about" },
  );

export const reminderPatchSchema = z
  .object({ enabled: z.boolean().optional(), timeOfDay: z.string().regex(TIME).optional() })
  .refine((v) => v.enabled !== undefined || v.timeOfDay !== undefined, { message: "Nothing to change" });

/** Current "HH:MM" in an IANA timezone; falls back to UTC for an unknown zone. */
export function hhmmNow(timezone: string, now: Date = new Date()): string {
  const fmt = (tz: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  try {
    return fmt(timezone);
  } catch {
    return fmt("UTC");
  }
}

/** HH:MM strings compare correctly as text. */
export function timeReached(timeOfDay: string, nowHHMM: string): boolean {
  return timeOfDay <= nowHHMM;
}

/** "Every day", "Mon, Wed, Fri". */
export function daysText(weekdays: readonly number[] | null): string {
  if (!weekdays?.length) return "Every day";
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => weekdays.includes(d)).map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ");
}
