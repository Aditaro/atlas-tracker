import { describe, expect, it } from "vitest";

import {
  startStudySessionSchema,
  studyPresetInputSchema,
  timerPresetShapeSchema,
} from "./study-shared";

describe("study timer validation", () => {
  it("accepts a finite custom preset", () => {
    expect(
      studyPresetInputSchema.safeParse({
        name: "Deep practice",
        focusSeconds: 50 * 60,
        shortBreakSeconds: 10 * 60,
        longBreakSeconds: 25 * 60,
        cyclesBeforeLongBreak: 3,
        plannedFocusBlocks: 3,
      }).success,
    ).toBe(true);
  });

  it("accepts Flow only when every timed field is empty", () => {
    expect(
      timerPresetShapeSchema.safeParse({
        focusSeconds: null,
        shortBreakSeconds: null,
        longBreakSeconds: null,
        cyclesBeforeLongBreak: null,
        plannedFocusBlocks: null,
      }).success,
    ).toBe(true);
    expect(
      timerPresetShapeSchema.safeParse({
        focusSeconds: null,
        shortBreakSeconds: 300,
        longBreakSeconds: null,
        cyclesBeforeLongBreak: null,
        plannedFocusBlocks: null,
      }).success,
    ).toBe(false);
  });

  it("requires both long-break fields", () => {
    expect(
      timerPresetShapeSchema.safeParse({
        focusSeconds: 1500,
        shortBreakSeconds: 300,
        longBreakSeconds: 900,
        cyclesBeforeLongBreak: null,
        plannedFocusBlocks: 4,
      }).success,
    ).toBe(false);
  });

  it("keeps an optional session note separate from its label", () => {
    const result = startStudySessionSchema.safeParse({
      intention: "Linear algebra practice",
      notes: "Sections 4.2–4.4; work through the marked problems.",
      plan: {
        phases: [
          {
            index: 0,
            kind: "focus",
            cycle: 1,
            plannedSeconds: 45 * 60,
            isLongBreak: false,
          },
        ],
        plannedFocusSeconds: 45 * 60,
        plannedBreakSeconds: 0,
      },
    });

    expect(result.success).toBe(true);
  });
});
