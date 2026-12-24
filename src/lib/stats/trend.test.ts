import { describe, expect, it } from "vitest";
import { compareToAverage } from "./trend";

describe("compareToAverage", () => {
  it("is null with no priors — a first period has no trend", () => {
    expect(compareToAverage(100, [])).toBeNull();
  });

  it("is null when the priors average to zero", () => {
    expect(compareToAverage(100, [0, 0])).toBeNull();
  });

  it("single-prior: period-over-period", () => {
    const cmp = compareToAverage(120, [100]);
    expect(cmp).toEqual({ avgValue: 100, deltaValue: 20, changeRatio: 0.2 });
  });

  it("multi-prior: current vs the average of several priors", () => {
    const cmp = compareToAverage(90, [100, 80, 120]);
    // avg = 100, delta = -10, ratio = -0.1
    expect(cmp).toEqual({ avgValue: 100, deltaValue: -10, changeRatio: -0.1 });
  });

  it("changeRatio is negative when current is below average", () => {
    const cmp = compareToAverage(50, [100]);
    expect(cmp!.changeRatio).toBeLessThan(0);
  });
});
