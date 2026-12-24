/**
 * Browser-safe shapes for manual challenge creation and today's check-in.
 *
 * Sources such as habits and workouts deliberately are not accepted here yet:
 * a rule is either reliably manual or reliably linked, never a half-working
 * "automatic" promise. Linking existing data is a later, additive step.
 */
import { z } from "zod";

import { isValidDateString } from "@/lib/dates";

export const CHALLENGE_RULE_KINDS = ["bool", "count", "duration", "metric", "note"] as const;

const targetValue = z.number().finite().positive().max(1_000_000).nullish();

export const challengeRuleInputSchema = z
  .object({
    label: z.string().trim().min(1, "Name this rule").max(120),
    kind: z.enum(CHALLENGE_RULE_KINDS),
    targetValue,
    unit: z.string().trim().max(32).nullish(),
  })
  .superRefine((rule, ctx) => {
    if (rule.kind !== "bool" && rule.kind !== "note" && !rule.targetValue) {
      ctx.addIssue({ code: "custom", path: ["targetValue"], message: "Set a target" });
    }
  });

export const challengeInputSchema = z.object({
  /** Client-generated: replaying a create cannot make a second challenge. */
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Give it a name").max(120),
  description: z.string().trim().max(2_000).nullish(),
  durationDays: z.number().int().min(1).max(3_650),
  strictMode: z.boolean().default(true),
  rules: z.array(challengeRuleInputSchema).min(1).max(12),
});

export type ChallengeInput = z.infer<typeof challengeInputSchema>;

export const challengeCheckInSchema = z.object({
  date: z.string().refine(isValidDateString, "Expected YYYY-MM-DD"),
  note: z.string().trim().max(500).nullish(),
  logs: z
    .array(
      z.object({
        ruleId: z.string().uuid(),
        done: z.boolean().optional(),
        value: z.number().finite().min(0).max(1_000_000).optional(),
        /** For a rule kept by writing something. */
        note: z.string().trim().max(2_000).optional(),
      }),
    )
    .max(12),
});

export type ChallengeCheckIn = z.infer<typeof challengeCheckInSchema>;
