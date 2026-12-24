import { describe, expect, it } from "vitest";

import { areaCoverage } from "./coverage";

describe("areaCoverage", () => {
  it("keeps unlogged areas visible without treating them as failures", () => {
    const coverage = areaCoverage([
      {
        date: "2026-09-14",
        segments: [
          { family: "mind", value: 2, label: "2 mind" },
          { family: "body", value: 1, label: "1 body" },
        ],
      },
    ]);

    expect(coverage.find((area) => area.family === "mind")).toMatchObject({
      daysTracked: 1,
      entries: 2,
    });
    expect(coverage.find((area) => area.family === "money")).toMatchObject({
      daysTracked: 0,
      entries: 0,
    });
  });
});
