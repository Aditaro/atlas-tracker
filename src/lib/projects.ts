/** Browser-safe project payloads, and how far along a project is. */
import { z } from "zod";
import { diffDays, isValidDateString, shortDate, type DateString } from "@/lib/dates";

const day = z.string().refine(isValidDateString, "Expected YYYY-MM-DD");

const fields = {
  name: z.string().trim().min(1, "Give it a name").max(80),
  description: z.string().trim().max(2_000).nullish(),
  dueOn: day.nullish(),
};
export const projectInputSchema = z.object({ id: z.string().uuid().optional(), ...fields });
export const projectPatchSchema = z.object({ ...fields, finished: z.boolean() }).partial().refine((patch) => Object.keys(patch).length > 0, "Nothing to change");
/** Put a task or goal you already have in the project, or take it out. */
export const projectItemSchema = z.object({ kind: z.enum(["task", "goal"]), id: z.string().uuid(), on: z.boolean() });

type GoalState = { status: string; progress: { complete: boolean } | null };
/** Marked as reached, or its number got there by itself. */
export const goalReached = (goal: GoalState) => goal.status === "achieved" || (goal.status !== "abandoned" && Boolean(goal.progress?.complete));

/**
 * Things finished out of things to finish. A repeating task is never finished and a dropped goal
 * isn't coming, so neither holds the project back. `pct` is null with nothing to count yet.
 */
export function projectProgress(tasks: { status: string; recurrenceRule: string | null }[], goals: GoalState[]) {
  const counted = [
    ...tasks.filter((t) => t.status !== "cancelled" && !t.recurrenceRule).map((t) => t.status === "done"),
    ...goals.filter((g) => g.status !== "abandoned").map(goalReached),
  ];
  const done = counted.filter(Boolean).length, total = counted.length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : null };
}

/** "By 12 Jan, 18 days left". Late is said plainly: it is your own deadline. */
export function deadline(dueOn: DateString, today: DateString) {
  const left = diffDays(dueOn, today), days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  return `By ${shortDate(dueOn, { relativeTo: today })}, ${left > 0 ? `${days(left)} left` : left === 0 ? "today" : `${days(-left)} over`}`;
}
