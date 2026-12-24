import { z } from "zod";
import { isValidDateString } from "@/lib/dates";

const day = z.string().refine(isValidDateString, "Use a real date");
export const IDEA_STATUSES = ["raw", "exploring", "shelved", "built"] as const;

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
