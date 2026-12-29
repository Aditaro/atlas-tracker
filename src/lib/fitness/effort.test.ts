import { describe, expect, it } from "vitest";

import {
  displayEffort,
  rirOf,
  toScale,
} from "./effort";

describe("rirOf", () => {
  it("passes an RIR rating through", () => {
    expect(rirOf({ rpe: 2, effortScale: "rir" })).toBe(2);
  });

  it("converts RPE to RIR", () => {
    expect(rirOf({ rpe: 8, effortScale: "rpe" })).toBe(2);
    expect(rirOf({ rpe: 10, effortScale: "rpe" })).toBe(0);
  });

  it("reads a scale-less rating as RPE — that is what legacy rows are", () => {
    // The column was called `rpe` before the scale existed. The 742 seeded
    // sets are exactly this case.
    expect(rirOf({ rpe: 8, effortScale: null })).toBe(2);
  });

  it("treats zero as a rating, not as absent", () => {
    // A set taken to failure is RIR 0. Falsy checks lose it.
    expect(rirOf({ rpe: 0, effortScale: "rir" })).toBe(0);
  });

  it("returns null for an unrated set", () => {
    expect(rirOf({ rpe: null, effortScale: null })).toBeNull();
    expect(rirOf({ rpe: null, effortScale: "rir" })).toBeNull();
    expect(rirOf(null)).toBeNull();
  });

  it("round-trips through the display scale", () => {
    for (const scale of ["rir", "rpe"] as const) {
      for (const rir of [0, 1, 2, 3, 4]) {
        expect(rirOf({ rpe: toScale(scale, rir), effortScale: scale })).toBe(rir);
      }
    }
  });

  it("puts a history mixing both scales onto one axis", () => {
    // The whole reason for an internal unit: these are the same effort.
    expect(rirOf({ rpe: 2, effortScale: "rir" })).toBe(
      rirOf({ rpe: 8, effortScale: "rpe" }),
    );
  });
});

describe("displayEffort", () => {
  it("converts a stored rating into the scale on screen", () => {
    // RPE 8 and RIR 2 are the same set. Showing "8" under an RIR header — and
    // writing it back as RIR 8 — would turn a near-maximal set into an easy
    // one with nobody touching it.
    expect(displayEffort({ rpe: 8, effortScale: "rpe" }, "rir")).toBe(2);
    expect(displayEffort({ rpe: 2, effortScale: "rir" }, "rpe")).toBe(8);
  });

  it("leaves a rating alone when the scale already matches", () => {
    expect(displayEffort({ rpe: 2, effortScale: "rir" }, "rir")).toBe(2);
    expect(displayEffort({ rpe: 8, effortScale: "rpe" }, "rpe")).toBe(8);
  });

  it("reads a scale-less legacy rating as RPE", () => {
    expect(displayEffort({ rpe: 8, effortScale: null }, "rir")).toBe(2);
  });

  it("survives a round trip in either direction", () => {
    for (const stored of ["rir", "rpe"] as const) {
      for (const shown of ["rir", "rpe"] as const) {
        for (const rir of [0, 1, 2, 3, 4]) {
          const value = toScale(stored, rir);
          const displayed = displayEffort({ rpe: value, effortScale: stored }, shown)!;
          // Re-saving what is on screen, in the scale it is shown in, must
          // mean exactly what it did before.
          expect(rirOf({ rpe: displayed, effortScale: shown })).toBe(rir);
        }
      }
    }
  });

  it("keeps an unrated set unrated", () => {
    expect(displayEffort({ rpe: null, effortScale: null }, "rir")).toBeNull();
  });
});
