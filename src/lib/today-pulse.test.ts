import { describe, expect, it } from "vitest";

import { buildTodayPulse } from "./today-pulse";

describe("buildTodayPulse", () => {
  it("summarises the latest seven days and today's areas", () => {
    const days = Array.from({ length: 8 }, (_, index) => ({
      date: `2026-09-${String(index + 1).padStart(2, "0")}`,
      segments:
        index === 0
          ? [{ family: "body" as const, value: 1, label: "1 body" }]
          : index === 7
            ? [
                { family: "mind" as const, value: 1, label: "1 mind" },
                { family: "tasks" as const, value: 1, label: "1 tasks" },
              ]
            : [],
    }));

    expect(buildTodayPulse(days)).toEqual({
      daysTracked: 1,
      dayCount: 7,
      todayAreas: ["Mind", "Tasks"],
    });
  });
});
