/** Pure decision-review lifecycle rules. No database or clock access here. */
import { compareDates, type DateString } from "@/lib/dates";

export type DecisionStatus = "active" | "reviewed" | "archived";
export type DecisionReviewOutcome = "helpful" | "mixed" | "not_helpful" | "too_early";

export function canReviewDecision(decidedOn: DateString, reviewedOn: DateString) {
  return compareDates(reviewedOn, decidedOn) >= 0;
}

/** A "too early" check-in records uncertainty but does not close the loop. */
export function statusAfterDecisionReview(
  current: DecisionStatus,
  outcome: DecisionReviewOutcome,
): DecisionStatus {
  if (current === "archived" || outcome === "too_early") return current;
  return "reviewed";
}
