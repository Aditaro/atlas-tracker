import { describe, expect, it } from "vitest";

import { decisionInputSchema, decisionReviewInputSchema } from "./decisions-shared";

describe("decision payloads", () => {
  it("requires a choice and a chronological review date", () => {
    expect(decisionInputSchema.safeParse({ question: "Keep the plan?", choice: "", decidedOn: "2026-09-26" }).success).toBe(false);
    expect(decisionInputSchema.safeParse({ question: "Keep the plan?", choice: "Yes", decidedOn: "2026-09-26", reviewDueOn: "2026-09-25" }).success).toBe(false);
  });

  it("requires an observed outcome for a review", () => {
    expect(decisionReviewInputSchema.safeParse({ reviewedOn: "2026-09-27", outcome: "helpful", whatHappened: "" }).success).toBe(false);
    expect(decisionReviewInputSchema.safeParse({ reviewedOn: "2026-09-27", outcome: "helpful", whatHappened: "It improved the schedule." }).success).toBe(true);
  });

  it("keeps evidence links typed, focused, and non-duplicated", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const base = { question: "Keep the plan?", choice: "Yes", decidedOn: "2026-09-26" };
    expect(decisionInputSchema.safeParse({ ...base, links: [{ sourceType: "habit", sourceId: id, role: "signal" }] }).success).toBe(true);
    expect(decisionInputSchema.safeParse({ ...base, links: [{ sourceType: "habit", sourceId: id, role: "signal" }, { sourceType: "habit", sourceId: id, role: "context" }] }).success).toBe(false);
    expect(decisionInputSchema.safeParse({ ...base, links: [{ sourceType: "not_a_source", sourceId: id, role: "signal" }] }).success).toBe(false);
  });
});
