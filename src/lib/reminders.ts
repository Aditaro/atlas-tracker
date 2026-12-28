import { z } from "zod";
import { addDays, dayOfWeek, shortDate, type DateString } from "@/lib/dates";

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
/** 0 = Sunday. All seven is the same as none: every day. */
const WEEKDAYS = z.array(z.number().int().min(0).max(6)).min(1).max(7).transform((days) => { const kept = [...new Set(days)].sort(); return kept.length === 7 ? undefined : kept; });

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
    weekdays: WEEKDAYS.optional(),
    title: z.string().trim().min(1).max(120).optional(),
    timeOfDay: z.string().regex(TIME, "Use HH:MM"),
  })
  .refine(
    // Exactly the one target its kind calls for, and words for a free-text nudge.
    (v) => (Object.keys(REMINDER_TARGETS) as TargetKind[]).every((k) => (v.kind === k) === !!v[REMINDER_TARGETS[k]]) && (v.kind !== "daily" || !!v.title),
    { message: "Say what to remind you about" },
  );

export const reminderPatchSchema = z
  .object({ enabled: z.boolean().optional(), timeOfDay: z.string().regex(TIME).optional(), weekdays: WEEKDAYS.transform((days) => days ?? null).optional() })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Nothing to change" });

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

/** "19:00" as "7:00 PM". */
export function clock(time: string): string {
  const [hour, minute] = time.split(":");
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "AM" : "PM"}`;
}

/** What is set, in one line: "Every day at 7:00 PM". */
export function whenText(r: { kind: string; weekdays: readonly number[] | null; timeOfDay: string }): string {
  return `${r.kind === "task" ? "On its day" : daysText(r.weekdays)} at ${clock(r.timeOfDay)}`;
}

export type PlanItem = {
  id: string;
  /** "HH:MM" on the phone's own clock. */
  time: string;
  text: string;
  /** Where tapping it goes. */
  path: string;
  /** Only on these days; without it, every day (or every one of `weekdays`). */
  dates?: DateString[];
  /** 0 = Sunday. */
  weekdays?: number[];
  /** Already dealt with today. */
  skip?: DateString;
};
/** How far ahead dated ones are worked out, in case Atlas isn't opened for a while. */
export const HORIZON = 60;

/** Is this one meant for `date`? The Android app applies the same rule. */
export function planCovers(item: PlanItem, date: DateString): boolean {
  if (item.skip === date) return false;
  if (item.dates) return item.dates.includes(date);
  return !item.weekdays || item.weekdays.includes(dayOfWeek(date));
}

/** The next day one comes, or null. The Android app looks ahead the same way. Days and clock times only, so a clock change can't move it. */
export function nextDay(item: PlanItem, today: DateString, nowHHMM: string): DateString | null {
  for (let ahead = timeReached(item.time, nowHHMM) ? 1 : 0; ahead <= HORIZON; ahead++) {
    const date = addDays(today, ahead);
    if (planCovers(item, date)) return date;
  }
  return null;
}

/** For each reminder in the plan, when it next comes: "today", "tomorrow", "4 Jan". */
export function nextTexts(items: PlanItem[], today: DateString, nowHHMM: string): Record<string, string> {
  const next: Record<string, DateString> = {};
  for (const item of items) {
    const id = item.id.split(":")[0], date = nextDay(item, today, nowHHMM);
    if (date && (!next[id] || date < next[id])) next[id] = date;
  }
  return Object.fromEntries(Object.entries(next).map(([id, d]) => [id, d === today ? "today" : d === addDays(today, 1) ? "tomorrow" : shortDate(d, { relativeTo: today })]));
}
