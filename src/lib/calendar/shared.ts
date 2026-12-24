/**
 * shared.ts — the events module's wire shapes.
 *
 * One zod schema, imported by both the client form and the route handler, so
 * validation cannot drift. Mirrors src/lib/finance/shared.ts.
 *
 * BROWSER-PORTABLE.
 */
import { z } from "zod";

import { isValidDateString } from "@/lib/dates";

export const EVENT_KINDS = ["milestone", "event", "reminder"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  event: "Event",
  milestone: "Milestone",
  reminder: "Reminder",
};

export const EVENT_KIND_HINTS: Record<EventKind, string> = {
  event: "Something happening — a trip, a dinner, an interview.",
  milestone: "A day worth remembering afterwards.",
  reminder: "A nudge on the day, not a task to tick off.",
};

/** "09:00" — the wire format for a wall-clock time. */
const timeField = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:MM");

export const eventInputSchema = z
  .object({
    /** Client-generated so a replayed write lands on the same row. */
    id: z.string().uuid().optional(),
    title: z.string().trim().min(1, "Give it a name").max(200),
    description: z.string().trim().max(2000).optional().nullable(),
    /** The day it happens, in the user's own timezone. */
    date: z.string().refine(isValidDateString, "Expected YYYY-MM-DD"),
    /** Null for an all-day entry. */
    startTime: timeField.nullish(),
    endTime: timeField.nullish(),
    kind: z.enum(EVENT_KINDS).default("event"),
    location: z.string().trim().max(200).optional().nullable(),
    withWhom: z.string().trim().max(200).optional().nullable(),
    rating: z.number().int().min(1).max(5).optional().nullable(),
  })
  .refine(
    // An end before its start is either a typo or a midnight crossing, and
    // guessing which is how a one-hour dinner becomes a 23-hour one.
    (input) => !input.startTime || !input.endTime || input.endTime > input.startTime,
    { message: "That ends before it starts", path: ["endTime"] },
  )
  .refine(
    /*
     * An end with no start is not an all-day entry with extra information —
     * it is a row that says all_day AND carries an end instant, which nothing
     * downstream can read. The detail page drops the end on the way back out,
     * so the next save would silently discard it too.
     */
    (input) => !input.endTime || Boolean(input.startTime),
    { message: "Give it a start time too", path: ["endTime"] },
  );
export type EventInput = z.infer<typeof eventInputSchema>;

/** "19:00", or "All day" when there is no time on it. */
export function describeTime(
  startTime: string | null,
  endTime: string | null,
): string {
  if (!startTime) return "All day";
  return endTime ? `${startTime}–${endTime}` : startTime;
}
