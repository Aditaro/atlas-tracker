import { describe, expect, it } from "vitest";

import { goalInputSchema } from "./goals-shared";

const validGoal = {
  title: "Read more", targetValue: 40, startsOn: "2026-09-26", dueOn: "2026-10-26",
  direction: "increase", sourceType: "habit", sourceId: "00000000-0000-4000-8000-000000000001", aggregation: "count",
};

describe("goal wire validation", () => {
  it("accepts an explicitly linked derived goal", () => {
    expect(goalInputSchema.safeParse(validGoal).success).toBe(true);
  });

  it("rejects source/aggregation combinations it cannot calculate", () => {
    expect(goalInputSchema.safeParse({ ...validGoal, sourceType: "account", aggregation: "count" }).success).toBe(false);
  });

  it("rejects a deadline before the start and a non-positive target", () => {
    expect(goalInputSchema.safeParse({ ...validGoal, dueOn: "2026-09-25" }).success).toBe(false);
    expect(goalInputSchema.safeParse({ ...validGoal, targetValue: 0 }).success).toBe(false);
  });
});
