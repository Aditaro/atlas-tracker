import { describe, expect, it } from "vitest";
import { baselineSaving, budgetFinding, budgetStatus, monthsToTarget, targetDate } from "./budgets";

describe("budgetStatus", () => {
  it("is over once spend passes the budget", () => {
    expect(budgetStatus({ budgetMinor: 1000, spentMinor: 1200, month: "2026-12-01", today: "2026-12-10" }).state).toBe("over");
  });
  it("watches a pace that will overshoot, but not in the first 3 days", () => {
    const base = { budgetMinor: 3100, month: "2026-12-01" };
    expect(budgetStatus({ ...base, spentMinor: 2000, today: "2026-12-10" })).toMatchObject({ state: "watch", projectedMinor: 6200 });
    expect(budgetStatus({ ...base, spentMinor: 2000, today: "2026-12-02" }).state).toBe("ok");
    expect(budgetStatus({ ...base, spentMinor: 1000, today: "2026-12-10" }).state).toBe("ok");
  });
  it("uses actual spend for a finished month", () => {
    expect(budgetStatus({ budgetMinor: 1000, spentMinor: 900, month: "2026-11-01", today: "2026-12-10" })).toMatchObject({ state: "ok", projectedMinor: 900, remainingMinor: 100 });
  });
});

describe("budgetFinding", () => {
  it("names what is over, then what is about to be", () => {
    const say = (states: Record<string, "ok" | "watch" | "over">) => budgetFinding(Object.entries(states).map(([name, state]) => ({ name, state })));
    expect(say({ Protein: "over", Travel: "over", Food: "watch" })).toBe("Protein and Travel are over.");
    expect(say({ A: "over", B: "over", C: "over" })).toBe("A, B and C are over.");
    expect(say({ A: "over", B: "over", C: "over", D: "over" })).toBe("4 of them are over.");
    expect(say({ Protein: "watch", Food: "ok" })).toBe("Protein is on pace to go over.");
    expect(say({ Food: "ok" })).toBe("Nothing is over.");
  });
});

describe("predictor", () => {
  it("counts whole months, zero when reached, null when never", () => {
    expect(monthsToTarget({ currentMinor: 0, targetMinor: 1000, monthlyMinor: 300 })).toBe(4);
    expect(monthsToTarget({ currentMinor: 1000, targetMinor: 1000, monthlyMinor: 0 })).toBe(0);
    expect(monthsToTarget({ currentMinor: 0, targetMinor: 1000, monthlyMinor: -5 })).toBeNull();
  });
  it("lands on the end of the month and averages the baseline", () => {
    expect(targetDate("2026-12-17", 2)).toBe("2027-02-28");
    expect(baselineSaving([100, 200, 301])).toBe(200);
    expect(baselineSaving([])).toBe(0);
  });
});
