import { describe, expect, it } from "vitest";

import { challengeCheckInSchema, challengeInputSchema } from "./challenges-shared";

const validChallenge = {
  name: "Thirty days of deep work",
  durationDays: 30,
  strictMode: true,
  rules: [
    { label: "One focused session", kind: "bool", targetValue: null, unit: null },
    { label: "Read", kind: "duration", targetValue: 30, unit: "minutes" },
  ],
};

describe("challenge wire validation", () => {
  it("accepts manual boolean and measured rules", () => {
    expect(challengeInputSchema.safeParse(validChallenge).success).toBe(true);
  });

  it("does not allow a challenge with no daily rule", () => {
    expect(challengeInputSchema.safeParse({ ...validChallenge, rules: [] }).success).toBe(false);
  });

  it("requires a positive target for a measured rule", () => {
    expect(challengeInputSchema.safeParse({
      ...validChallenge,
      rules: [{ label: "Walk", kind: "duration", targetValue: null, unit: "minutes" }],
    }).success).toBe(false);
  });

  it("bounds duration and check-in values", () => {
    expect(challengeInputSchema.safeParse({ ...validChallenge, durationDays: 0 }).success).toBe(false);
    expect(challengeCheckInSchema.safeParse({
      date: "2026-02-30",
      logs: [{ ruleId: "00000000-0000-4000-8000-000000000001", value: -1 }],
    }).success).toBe(false);
  });
});
