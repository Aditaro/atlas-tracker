import { describe, expect, it } from "vitest";
import { formatStudyDuration } from "./study-timer";

describe("formatStudyDuration", () => {
  it("rounds a visible countdown up to the next whole second", () => {
    expect(formatStudyDuration(1)).toBe("00:01");
    expect(formatStudyDuration(59_001)).toBe("01:00");
  });

  it("keeps hours visible for long study blocks", () => {
    expect(formatStudyDuration(12 * 60 * 60 * 1_000)).toBe("12:00:00");
  });
});
