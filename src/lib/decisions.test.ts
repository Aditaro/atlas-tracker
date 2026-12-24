import { describe, expect, it } from "vitest";

import { canReviewDecision, statusAfterDecisionReview } from "./decisions";

describe("decision review lifecycle", () => {
  it("never accepts a review before the decision", () => {
    expect(canReviewDecision("2026-09-26", "2026-09-25")).toBe(false);
    expect(canReviewDecision("2026-09-26", "2026-09-26")).toBe(true);
  });

  it("keeps too-early check-ins active and preserves archives", () => {
    expect(statusAfterDecisionReview("active", "too_early")).toBe("active");
    expect(statusAfterDecisionReview("active", "helpful")).toBe("reviewed");
    expect(statusAfterDecisionReview("archived", "mixed")).toBe("archived");
  });
});
