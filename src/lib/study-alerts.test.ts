import { describe, expect, it } from "vitest";

import { timerAlertCopy } from "./study-alerts";

describe("timerAlertCopy", () => {
  it("describes the next phase without silently advancing it", () => {
    expect(
      timerAlertCopy({ kind: "focus", isLongBreak: false, hasNextPhase: true }),
    ).toEqual({
      title: "Focus block complete",
      body: "Take a short break when you are ready.",
    });
  });

  it("gives a different final-session cue", () => {
    expect(
      timerAlertCopy({ kind: "focus", isLongBreak: false, hasNextPhase: false }).title,
    ).toBe("Study session complete");
  });
});
