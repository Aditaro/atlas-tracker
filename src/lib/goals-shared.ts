/** Browser-safe goal payloads and the source combinations Atlas can verify. */
import { z } from "zod";

import { compareDates, isValidDateString } from "@/lib/dates";
import { supportsCadence } from "@/lib/goal-cadence";

/**
 * For "task" the source id is a project and for "workout" a routine; the user's own id
 * in either place means "all tasks" / "all workouts".
 */
export const GOAL_SOURCE_TYPES = ["habit", "metric_series", "account", "task", "workout", "hobby"] as const;
export type GoalSourceType = (typeof GOAL_SOURCE_TYPES)[number];

export const GOAL_AGGREGATIONS = ["count", "sum", "streak", "latest", "balance"] as const;
export type GoalAggregationInput = (typeof GOAL_AGGREGATIONS)[number];

export type GoalSourceOption = {
  id: string;
  type: GoalSourceType;
  label: string;
  unit: string | null;
  direction: "increase" | "decrease";
  aggregations: readonly GoalAggregationInput[];
};

const dateField = z.string().refine(isValidDateString, "Expected YYYY-MM-DD");

const sourceAggregationIsSupported: Record<GoalSourceType, readonly GoalAggregationInput[]> = {
  habit: ["count", "sum", "streak"],
  metric_series: ["latest"],
  account: ["balance"],
  task: ["count"],
  workout: ["count"],
  /** Sum is hours practised; count is sessions. */
  hobby: ["sum", "count"],
};

export function aggregationsForGoalSource(sourceType: GoalSourceType) {
  return sourceAggregationIsSupported[sourceType];
}

export const goalInputSchema = z
  .object({
    /** Client-generated: an offline replay cannot create another goal. */
    id: z.string().uuid().optional(),
    title: z.string().trim().min(1, "Give this goal a name").max(160),
    description: z.string().trim().max(2_000).nullish(),
    targetValue: z.number().finite().positive().max(1_000_000_000),
    unit: z.string().trim().max(32).nullish(),
    projectId: z.string().uuid().nullish(),
    startsOn: dateField,
    dueOn: dateField.nullish(),
    direction: z.enum(["increase", "decrease"]),
    sourceType: z.enum(GOAL_SOURCE_TYPES),
    sourceId: z.string().uuid(),
    aggregation: z.enum(GOAL_AGGREGATIONS),
    /** Optional "N per week/month" target on top of the overall one. */
    cadence: z.enum(["weekly", "monthly"]).nullish(),
    cadenceTarget: z.number().finite().positive().max(1_000_000).nullish(),
    /** More habits counted into the same total (same method). Habits only. */
    extraSourceIds: z.array(z.string().uuid()).max(4).default([]),
  })
  .superRefine((goal, ctx) => {
    if (!aggregationsForGoalSource(goal.sourceType).includes(goal.aggregation)) {
      ctx.addIssue({ code: "custom", path: ["aggregation"], message: "That source cannot use this progress method" });
    }
    if (goal.cadence || goal.cadenceTarget != null) {
      if (!goal.cadence || goal.cadenceTarget == null) {
        ctx.addIssue({ code: "custom", path: ["cadenceTarget"], message: "Choose both a period and a target" });
      } else if (!supportsCadence(goal.sourceType, goal.aggregation)) {
        ctx.addIssue({ code: "custom", path: ["cadence"], message: "Weekly and monthly targets need a counted source" });
      }
    }
    if (goal.extraSourceIds.length > 0) {
      if (goal.sourceType !== "habit" || !supportsCadence(goal.sourceType, goal.aggregation)) {
        ctx.addIssue({ code: "custom", path: ["extraSourceIds"], message: "Only counted or summed habits can be combined" });
      }
      const all = [goal.sourceId, ...goal.extraSourceIds];
      if (new Set(all).size !== all.length) ctx.addIssue({ code: "custom", path: ["extraSourceIds"], message: "Each habit can only be added once" });
    }
    if (goal.dueOn && compareDates(goal.dueOn, goal.startsOn) < 0) {
      ctx.addIssue({ code: "custom", path: ["dueOn"], message: "Deadline must be on or after the start" });
    }
  });

/** A goal with no number to reach, like learning to dunk. Your notes are the record, and you say when it's done. */
export const noteGoalInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    track: z.literal("notes"),
    projectId: z.string().uuid().nullish(),
    title: z.string().trim().min(1, "Give this goal a name").max(160),
    description: z.string().trim().max(2_000).nullish(),
    startsOn: dateField,
    dueOn: dateField.nullish(),
  })
  .refine((goal) => !goal.dueOn || compareDates(goal.dueOn, goal.startsOn) >= 0, { path: ["dueOn"], message: "Deadline must be on or after the start" });

export const goalNoteSchema = z.object({ id: z.string().uuid(), date: dateField, body: z.string().trim().min(1).max(4_000) });

export type GoalInput = z.infer<typeof goalInputSchema>;

export const goalStatusSchema = z.object({ status: z.enum(["active", "paused", "achieved", "abandoned"]) });

const dateField2 = z.string().refine(isValidDateString, "Expected YYYY-MM-DD");

/** One reflection per goal per week; the server derives ownership and the week rule. */
export const checkinInputSchema = z.object({
  weekStart: dateField2,
  confidence: z.number().int().min(1).max(5),
  feeling: z.string().trim().max(200).nullish(),
  blockers: z.string().trim().max(1_000).nullish(),
  note: z.string().trim().max(2_000).nullish(),
});

export const milestoneInputSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, "Name the checkpoint").max(160),
  dueOn: dateField2,
});

export const milestonePatchSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    dueOn: dateField2.optional(),
    done: z.boolean().optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, "Nothing to change");
