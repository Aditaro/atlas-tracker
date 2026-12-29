/** What the habit routes accept. Apart from habits-shared.ts, which Home loads: only the server needs zod for these. */
import { z } from "zod";
import { BREAK_MODES } from "@/lib/break-habits";
import { isValidDateString } from "@/lib/dates";
import { DIFFICULTIES, HABIT_KINDS } from "@/lib/habits-shared";
import { AREA_KEYS } from "@/lib/progress";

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
