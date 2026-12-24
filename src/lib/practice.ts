import { z } from "zod";
import { isValidDateString } from "./dates";

/** Only web links are kept: a stored `javascript:` URL would run when clicked. */
const webUrl = z.string().trim().max(500).refine((u) => /^https?:\/\//i.test(u), "Use a http(s) link");

export const problemSchema = z.object({
  id: z.string().uuid().optional(),
  date: z.string().refine(isValidDateString),
  platform: z.string().trim().min(1).max(40).default("leetcode"),
  title: z.string().trim().min(1).max(200),
  difficulty: z.enum(["easy", "medium", "hard"]).nullable().default(null),
  topic: z.string().trim().max(60).nullable().default(null),
  url: webUrl.nullable().default(null),
  note: z.string().trim().max(5000).nullable().default(null),
});

export const problemPatchSchema = z.object({
  difficulty: z.enum(["easy", "medium", "hard"]).nullable(),
  topic: z.string().trim().max(60).nullable(),
  url: webUrl.nullable(),
  note: z.string().trim().max(5000).nullable(),
}).partial().refine((v) => Object.keys(v).length > 0);

export const SOLVED_SERIES = { key: "problems_solved", name: "Problems solved", unit: "problems" } as const;
