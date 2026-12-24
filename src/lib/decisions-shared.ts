/** Browser-safe payload validation for the decision ledger. */
import { z } from "zod";

import { compareDates, isValidDateString } from "@/lib/dates";

const dateField = z.string().refine(isValidDateString, "Expected YYYY-MM-DD");
const optionalText = (max: number) => z.string().trim().max(max).nullish();

export const DECISION_LINK_SOURCE_TYPES = ["habit", "metric_series", "account", "task", "note", "workout"] as const;
export type DecisionLinkSourceType = (typeof DECISION_LINK_SOURCE_TYPES)[number];

export const DECISION_LINK_ROLES = ["context", "action", "signal"] as const;
export type DecisionLinkRole = (typeof DECISION_LINK_ROLES)[number];

export type DecisionLinkSourceOption = {
  id: string;
  type: DecisionLinkSourceType;
  label: string;
};

export const decisionLinkInputSchema = z.object({
  sourceType: z.enum(DECISION_LINK_SOURCE_TYPES),
  sourceId: z.string().uuid(),
  role: z.enum(DECISION_LINK_ROLES),
});

export const DECISION_REVIEW_OUTCOMES = [
  "helpful",
  "mixed",
  "not_helpful",
  "too_early",
] as const;

export const decisionInputSchema = z
  .object({
    /** Client-generated so a future outbox can replay the create safely. */
    id: z.string().uuid().optional(),
    question: z.string().trim().min(1, "State the decision").max(500),
    choice: z.string().trim().min(1, "Record the choice").max(2_000),
    context: optionalText(4_000),
    rationale: optionalText(4_000),
    assumptions: optionalText(4_000),
    expectedOutcome: optionalText(4_000),
    decidedOn: dateField,
    reviewDueOn: dateField.nullish(),
    links: z.array(decisionLinkInputSchema).max(12, "Keep a decision focused on at most 12 records").default([]),
  })
  .superRefine((decision, ctx) => {
    if (decision.reviewDueOn && compareDates(decision.reviewDueOn, decision.decidedOn) < 0) {
      ctx.addIssue({ code: "custom", path: ["reviewDueOn"], message: "Review date must be on or after the decision date" });
    }
    const sources = new Set<string>();
    for (const [index, link] of decision.links.entries()) {
      const key = `${link.sourceType}:${link.sourceId}`;
      if (sources.has(key)) ctx.addIssue({ code: "custom", path: ["links", index], message: "Link each record only once" });
      sources.add(key);
    }
  });

export const decisionReviewInputSchema = z.object({
  /** Client-generated so a future outbox can replay the review safely. */
  id: z.string().uuid().optional(),
  reviewedOn: dateField,
  outcome: z.enum(DECISION_REVIEW_OUTCOMES),
  whatHappened: z.string().trim().min(1, "Describe what happened").max(4_000),
  nextChange: optionalText(4_000),
});

export type DecisionInput = z.infer<typeof decisionInputSchema>;
export type DecisionReviewInput = z.infer<typeof decisionReviewInputSchema>;
