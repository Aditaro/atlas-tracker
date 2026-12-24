/**
 * shared.ts — the tasks module's wire shapes.
 *
 * One zod schema per payload, imported by both the client form and the route
 * handler, so validation cannot drift. Mirrors src/lib/finance/shared.ts.
 *
 * BROWSER-PORTABLE.
 */
import { z } from "zod";

import { isValidDateString } from "@/lib/dates";
import { PRIORITIES } from "@/lib/tasks/grouping";

export const PRIORITY_LABELS: Record<(typeof PRIORITIES)[number], string> = {
  none: "Normal",
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

/**
 * The repeats a form should offer, as RRULEs.
 *
 * A free-text RRULE field is a field nobody fills in correctly. These five
 * cover what a personal task list actually repeats on; anything rarer is a
 * task you re-add by hand, which is cheaper than a rule builder.
 */
export const REPEAT_PRESETS = [
  { key: "none", label: "Doesn't repeat", rule: null },
  { key: "daily", label: "Every day", rule: "FREQ=DAILY" },
  { key: "weekly", label: "Every week", rule: "FREQ=WEEKLY" },
  { key: "fortnightly", label: "Every 2 weeks", rule: "FREQ=WEEKLY;INTERVAL=2" },
  { key: "monthly", label: "Every month", rule: "FREQ=MONTHLY" },
] as const;

export type RepeatKey = (typeof REPEAT_PRESETS)[number]["key"];

/** Which preset an existing rule came from, so an edit shows the right chip. */
export function repeatKeyFor(rule: string | null | undefined): RepeatKey {
  if (!rule) return "none";
  const match = REPEAT_PRESETS.find((preset) => preset.rule === rule);
  return match ? match.key : "none";
}

const dateField = z
  .string()
  .refine(isValidDateString, "Expected YYYY-MM-DD");

export const taskInputSchema = z.object({
  /** Client-generated so a replayed write lands on the same row. */
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, "Give it a name").max(200),
  notes: z.string().trim().max(2000).optional().nullable(),
  /**
   * The day you intend to DO it, not a deadline. One date rather than two:
   * a list that asks for both a due date and a do date on every task is a
   * list where both fields end up wrong.
   */
  scheduledFor: dateField.nullish(),
  priority: z.enum(PRIORITIES).default("none"),
  projectId: z.string().uuid().nullish(),
  /** RFC-5545 RRULE, or null. Validated against the presets, not free text. */
  recurrenceRule: z
    .string()
    .max(200)
    .nullish()
    .refine(
      (rule) => !rule || REPEAT_PRESETS.some((preset) => preset.rule === rule),
      "That repeat isn't one Atlas offers",
    ),
});
export type TaskInput = z.infer<typeof taskInputSchema>;

export const projectInputSchema = z.object({
  name: z.string().trim().min(1, "Give it a name").max(80),
  color: z.string().trim().max(16).optional().nullable(),
});
export type ProjectInput = z.infer<typeof projectInputSchema>;
