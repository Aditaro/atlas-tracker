import { z } from "zod";
import { isValidDateString, shortDate, type DateString } from "@/lib/dates";

const day = z.string().refine(isValidDateString, "Use a real date");
export const IDEA_STATUSES = ["raw", "exploring", "shelved", "built"] as const;
export type IdeaStatus = (typeof IDEA_STATUSES)[number];
/** What each folder is called, and what it says with nothing in it. */
export const IDEA_FOLDERS: Record<IdeaStatus, { label: string; empty: string }> = {
  raw: { label: "Raw", empty: "All clear. New ideas land here." },
  exploring: { label: "Exploring", empty: "For ideas you are looking into." },
  shelved: { label: "Shelved", empty: "For ideas that can wait." },
  built: { label: "Built", empty: "For ideas you made real." },
};

/** "Edited 26 Dec, 11:45 PM" on your own clock, or "Added …" while nothing has changed since. */
export function editedLabel(created: Date, updated: Date, timeZone: string, today: DateString): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone }).format(updated);
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(updated);
  return `${updated.getTime() === created.getTime() ? "Added" : "Edited"} ${shortDate(day, { relativeTo: today })}, ${time}`;
}

export const ideaInputSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(10000).nullable().default(null),
  status: z.enum(IDEA_STATUSES).default("raw"),
});
export const ideaPatchSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(10000).nullable(),
  status: z.enum(IDEA_STATUSES),
}).partial().refine((v) => Object.keys(v).length > 0, { message: "Nothing to change" });

export const hobbyInputSchema = z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(60) });
export const hobbySessionSchema = z.object({
  id: z.string().uuid().optional(),
  date: day,
  minutes: z.number().int().min(1).max(1440).nullable().default(null),
  note: z.string().trim().max(1000).nullable().default(null),
});

export const meditationSchema = z.object({
  id: z.string().uuid().optional(),
  date: day,
  minutes: z.number().int().min(1).max(1440),
  kind: z.string().trim().max(60).nullable().default(null),
  note: z.string().trim().max(2000).nullable().default(null),
});
