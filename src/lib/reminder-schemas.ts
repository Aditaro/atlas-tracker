/** What the reminder routes accept. Apart from reminders.ts, which every page loads: only the server needs zod for these. */
import { z } from "zod";
import { REMINDER_TARGETS, type TargetKind } from "@/lib/reminders";

const REMINDER_KINDS = ["daily", "habit", "task", "money", "birthday", "streak", "goal", "challenge", "hobby", "measure"] as const;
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
