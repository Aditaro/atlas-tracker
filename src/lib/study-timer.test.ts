import { describe, expect, it } from "vitest";
import {
  addTimerSeconds,
  advanceTimer,
  buildTimerPlan,
  pauseTimer,
  resumeTimer,
  snapshotTimer,
  startTimer,
} from "./study-timer";

const CLASSIC = {
  focusSeconds: 25 * 60,
  shortBreakSeconds: 5 * 60,
  longBreakSeconds: 15 * 60,
  cyclesBeforeLongBreak: 4,
  plannedFocusBlocks: 4,
};

describe("study timer", () => {
  it("builds a finite plan without an unnecessary final break", () => {
    const plan = buildTimerPlan(CLASSIC);
    expect(plan.phases.map((phase) => [phase.kind, phase.plannedSeconds, phase.isLongBreak])).toEqual([
      ["focus", 1500, false], ["break", 300, false], ["focus", 1500, false], ["break", 300, false],
      ["focus", 1500, false], ["break", 300, false], ["focus", 1500, false],
    ]);
    expect(plan.plannedFocusSeconds).toBe(6000);
    expect(plan.plannedBreakSeconds).toBe(900);
  });

  it("uses the long break at a completed long-break boundary when more focus follows", () => {
    const plan = buildTimerPlan({ ...CLASSIC, plannedFocusBlocks: 5 });
    expect(plan.phases[7]).toMatchObject({ kind: "break", isLongBreak: true, plannedSeconds: 900 });
  });

  it("derives remaining time from the absolute end rather than tick cadence", () => {
    const plan = buildTimerPlan({ ...CLASSIC, plannedFocusBlocks: 1 });
    const timer = startTimer(plan, 1_000);
    expect(snapshotTimer(timer, plan, 901_000).remainingMs).toBe(600_000);
    expect(snapshotTimer(timer, plan, 1_501_000).shouldAdvance).toBe(true);
  });

  it("freezes on pause and resumes with the preserved remainder", () => {
    const plan = buildTimerPlan({ ...CLASSIC, plannedFocusBlocks: 1 });
    const paused = pauseTimer(startTimer(plan, 0), 300_000);
    expect(snapshotTimer(paused, plan, 900_000).remainingMs).toBe(1_200_000);
    const resumed = resumeTimer(paused, 900_000);
    expect(snapshotTimer(resumed, plan, 2_100_000).shouldAdvance).toBe(true);
  });

  it("adds time without changing the current phase", () => {
    const plan = buildTimerPlan({ ...CLASSIC, plannedFocusBlocks: 1 });
    const extended = addTimerSeconds(startTimer(plan, 0), 300);
    expect(snapshotTimer(extended, plan, 1_500_000).remainingMs).toBe(300_000);
    expect(snapshotTimer(extended, plan, 1_500_000).completionPct).toBeCloseTo(83.333, 2);
    expect(() => addTimerSeconds(extended, 0)).toThrow(RangeError);
  });

  it("models Flow as an open-ended focus phase", () => {
    const plan = buildTimerPlan({ ...CLASSIC, focusSeconds: null, shortBreakSeconds: null, plannedFocusBlocks: null });
    const timer = startTimer(plan, 0);
    const snapshot = snapshotTimer(timer, plan, 3_600_000);
    expect(snapshot.remainingMs).toBeNull();
    expect(snapshot.completionPct).toBeNull();
    expect(snapshot.shouldAdvance).toBe(false);
  });

  it("preserves Flow elapsed time across a pause", () => {
    const plan = buildTimerPlan({ ...CLASSIC, focusSeconds: null, shortBreakSeconds: null, plannedFocusBlocks: null });
    const paused = pauseTimer(startTimer(plan, 0), 1_200_000);
    expect(snapshotTimer(paused, plan, 3_600_000).elapsedMs).toBe(1_200_000);
    const resumed = resumeTimer(paused, 3_600_000);
    expect(snapshotTimer(resumed, plan, 3_900_000).elapsedMs).toBe(1_500_000);
  });

  it("only advances one phase and finishes after the final focus", () => {
    const plan = buildTimerPlan({ ...CLASSIC, plannedFocusBlocks: 2 });
    const second = advanceTimer(startTimer(plan, 0), plan, 1_500_000);
    expect(second.phaseIndex).toBe(1);
    const focus2 = advanceTimer(second, plan, 1_800_000);
    expect(focus2.phaseIndex).toBe(2);
    expect(advanceTimer(focus2, plan, 3_300_000).state).toBe("finished");
  });
});
