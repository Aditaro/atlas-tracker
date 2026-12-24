import { describe, expect, it } from "vitest";

import { levelsOf } from "./muscles";
import {
  BODYWEIGHT_REF_LOAD_KG,
  daysSinceTrained,
  detrainedMuscles,
  FATIGUE_HALF_LIFE_MS,
  FATIGUE_LEVEL_RULES,
  FATIGUE_SCAN_MS,
  fatigueOf,
  halfLifeDecay,
  lastTrained,
  STRENGTH_FLOOR,
  STRENGTH_FULL_MS,
  STRENGTH_HALF_LIFE_MS,
  strengthFromAge,
  strengthOf,
  type StimulusEntry,
} from "./recovery";
import type { LoggedSet } from "./sets";

const NOW = Date.UTC(2026, 7, 24, 12, 0, 0);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const set = (over: Partial<LoggedSet> = {}): LoggedSet => ({
  setIndex: 0,
  kind: "normal",
  reps: 8,
  weightKg: 100,
  distanceM: null,
  durationS: null,
  completed: true,
  ...over,
});

/** A chest session `agoMs` before NOW. */
const chest = (agoMs: number, sets = [set(), set(), set()]): StimulusEntry => ({
  at: NOW - agoMs,
  muscles: { chest: 1, triceps: 0.4 },
  sets,
});

describe("halfLifeDecay", () => {
  it("is 1 at zero age and halves each half-life", () => {
    expect(halfLifeDecay(0, 100)).toBe(1);
    expect(halfLifeDecay(100, 100)).toBeCloseTo(0.5, 10);
    expect(halfLifeDecay(200, 100)).toBeCloseTo(0.25, 10);
  });

  it("treats a future timestamp as fresh rather than amplifying it", () => {
    expect(halfLifeDecay(-100, 100)).toBe(1);
  });
});

describe("fatigueOf", () => {
  it("is highest immediately after a session", () => {
    const now = fatigueOf([chest(0)], NOW);
    expect(now.chest).toBeGreaterThan(0.5);
  });

  it("fades smoothly rather than expiring at a boundary", () => {
    const at47 = fatigueOf([chest(47 * HOUR)], NOW).chest!;
    const at49 = fatigueOf([chest(49 * HOUR)], NOW).chest!;
    expect(at47).toBeGreaterThan(at49);
    // No cliff: two hours apart must not be a whole shading band apart.
    expect(at47 - at49).toBeLessThan(0.1);
  });

  it("halves the contribution over one half-life", () => {
    // Compare stimulus, not the saturated value: -ln(1-f) recovers it.
    const stimulus = (f: number) => -Math.log(1 - f);
    const fresh = stimulus(fatigueOf([chest(0)], NOW).chest!);
    const older = stimulus(fatigueOf([chest(FATIGUE_HALF_LIFE_MS)], NOW).chest!);
    expect(older / fresh).toBeCloseTo(0.5, 6);
  });

  it("saturates — a brutal session never pins the scale at 1", () => {
    const huge = chest(0, Array.from({ length: 40 }, (_, i) => set({ setIndex: i })));
    expect(fatigueOf([huge], NOW).chest!).toBeLessThan(1);
    expect(fatigueOf([huge], NOW).chest!).toBeGreaterThan(0.99);
  });

  it("weights a supporting muscle below the primary", () => {
    const now = fatigueOf([chest(0)], NOW);
    expect(now.triceps!).toBeLessThan(now.chest!);
  });

  it("accumulates across sessions", () => {
    const once = fatigueOf([chest(12 * HOUR)], NOW).chest!;
    const twice = fatigueOf([chest(12 * HOUR), chest(13 * HOUR)], NOW).chest!;
    expect(twice).toBeGreaterThan(once);
  });

  it("ignores warm-ups and unticked sets", () => {
    const prep = chest(0, [
      set({ kind: "warmup" }),
      set({ setIndex: 1, completed: false }),
    ]);
    expect(fatigueOf([prep], NOW).chest).toBeUndefined();
  });

  it("gives a bodyweight set a stimulus rather than none", () => {
    const pullups = {
      at: NOW,
      muscles: { "upper-back": 1 },
      sets: [set({ weightKg: 0, reps: 10 })],
    };
    const fatigue = fatigueOf([pullups], NOW)["upper-back"]!;
    // Reads as a 75 kg × 10 effort, not as zero.
    const loaded = fatigueOf(
      [{ ...pullups, sets: [set({ weightKg: BODYWEIGHT_REF_LOAD_KG, reps: 10 })] }],
      NOW,
    )["upper-back"]!;
    expect(fatigue).toBeCloseTo(loaded, 10);
  });

  it("gives timed work a stimulus too", () => {
    const plank = {
      at: NOW,
      muscles: { abs: 1 },
      sets: [set({ reps: null, weightKg: 0, durationS: 120 })],
    };
    expect(fatigueOf([plank], NOW).abs!).toBeGreaterThan(0);
  });

  it("leaves an untrained muscle absent, not zero", () => {
    expect(fatigueOf([chest(0)], NOW).hamstring).toBeUndefined();
  });

  it("drops sessions outside the scan window", () => {
    expect(fatigueOf([chest(FATIGUE_SCAN_MS + DAY)], NOW).chest).toBeUndefined();
  });

  it("loses nothing meaningful at the window edge", () => {
    // The bound is computational, so the last thing dropped must be invisible.
    const edge = fatigueOf([chest(FATIGUE_SCAN_MS - HOUR)], NOW).chest ?? 0;
    expect(edge).toBeLessThan(1e-5);
  });

  it("shades on fixed bands, not relative to the freshest muscle", () => {
    const cooked = levelsOf(fatigueOf([chest(0)], NOW), FATIGUE_LEVEL_RULES);
    const rested = levelsOf(fatigueOf([chest(6 * DAY)], NOW), FATIGUE_LEVEL_RULES);
    expect(cooked.chest).toBeGreaterThan(rested.chest);
    // Six days out, chest reads recovered even though it is the ONLY muscle
    // with any history — which a relative scale would have shown as maxed.
    expect(rested.chest).toBe(0);
  });
});

describe("strengthFromAge", () => {
  it("holds full value for a fortnight", () => {
    expect(strengthFromAge(0)).toBe(1);
    expect(strengthFromAge(STRENGTH_FULL_MS)).toBe(1);
  });

  it("halves four weeks after that", () => {
    expect(strengthFromAge(STRENGTH_FULL_MS + STRENGTH_HALF_LIFE_MS))
      .toBeCloseTo(0.5, 6);
  });

  it("never falls below the floor — detraining is not amnesia", () => {
    expect(strengthFromAge(5 * 365 * DAY)).toBe(STRENGTH_FLOOR);
  });
});

describe("strengthOf", () => {
  const history = [
    { at: NOW - 40 * DAY, muscles: { hamstring: 1 }, sets: [set()] },
    { at: NOW - 2 * DAY, muscles: { chest: 1 }, sets: [set()] },
  ];

  it("keeps a recently trained muscle at full", () => {
    expect(strengthOf(history, NOW).chest).toBe(1);
  });

  it("decays one that has been left alone", () => {
    expect(strengthOf(history, NOW).hamstring!).toBeLessThan(1);
    expect(strengthOf(history, NOW).hamstring!).toBeGreaterThan(STRENGTH_FLOOR);
  });

  it("omits a muscle with no history — never trained is not the same as lapsed", () => {
    expect(strengthOf(history, NOW).calves).toBeUndefined();
  });

  it("takes the most recent session for a muscle", () => {
    const both = [...history, { at: NOW, muscles: { hamstring: 1 }, sets: [set()] }];
    expect(lastTrained(both).hamstring).toBe(NOW);
    expect(strengthOf(both, NOW).hamstring).toBe(1);
  });

  it("does not count a session where nothing was performed", () => {
    const skipped = [
      { at: NOW, muscles: { calves: 1 }, sets: [set({ completed: false })] },
    ];
    expect(lastTrained(skipped).calves).toBeUndefined();
  });

  it("reports days since, and ranks what has slipped furthest first", () => {
    expect(daysSinceTrained(history, NOW).hamstring).toBe(40);
    const slipped = detrainedMuscles(history, NOW);
    expect(slipped.map((m) => m.muscle)).toEqual(["hamstring"]);
    expect(slipped[0].days).toBe(40);
  });
});
