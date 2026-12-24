import { describe, expect, it } from "vitest";

import {
  type XpEvent,
  isXpActionKind,
  levelForXp,
  levelsGained,
  progressToNextLevel,
  totalXpFromEvents,
  xpEventForAction,
  xpForAction,
  xpForLevel,
  habitXp,
} from "./xp";

/** Total XP at which each of the first ten levels is reached: 50 * (n-1)^2. */
const LEVEL_THRESHOLDS: Array<[level: number, xp: number]> = [
  [1, 0],
  [2, 50],
  [3, 200],
  [4, 450],
  [5, 800],
  [6, 1250],
  [7, 1800],
  [8, 2450],
  [9, 3200],
  [10, 4050],
];

describe("xpForLevel", () => {
  it("matches the documented thresholds for the first ten levels", () => {
    for (const [level, xp] of LEVEL_THRESHOLDS) {
      expect(xpForLevel(level), `level ${level}`).toBe(xp);
    }
  });

  it("clamps levels below 1", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(0)).toBe(0);
    expect(xpForLevel(-5)).toBe(0);
  });

  it("rejects non-finite input", () => {
    expect(() => xpForLevel(NaN)).toThrow(/finite/);
    expect(() => xpForLevel(Infinity)).toThrow(/finite/);
  });
});

describe("levelForXp", () => {
  it("hits each of the first ten level boundaries exactly", () => {
    for (const [level, xp] of LEVEL_THRESHOLDS) {
      expect(levelForXp(xp), `at exactly ${xp} XP`).toBe(level);
      if (xp > 0) {
        expect(levelForXp(xp - 1), `one XP short of level ${level}`).toBe(level - 1);
      }
      expect(levelForXp(xp + 1), `one XP past level ${level}`).toBe(level);
    }
  });

  it("stays inside a level for its whole band", () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(49)).toBe(1);
    expect(levelForXp(50)).toBe(2);
    expect(levelForXp(199)).toBe(2);
    expect(levelForXp(200)).toBe(3);
    expect(levelForXp(449)).toBe(3);
    expect(levelForXp(450)).toBe(4);
  });

  it("clamps negative and zero totals to level 1", () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(-1)).toBe(1);
    expect(levelForXp(-100000)).toBe(1);
  });

  it("inverts xpForLevel for a thousand levels, including where sqrt is imprecise", () => {
    // Every boundary must be exact rather than "exact for the levels someone
    // happened to check". The implementation corrects the float estimate with
    // integer comparisons instead of trusting sqrt's rounding.
    for (let level = 1; level <= 1000; level++) {
      const threshold = xpForLevel(level);
      expect(levelForXp(threshold), `boundary of level ${level}`).toBe(level);
      if (threshold > 0) {
        expect(levelForXp(threshold - 1), `just below level ${level}`).toBe(level - 1);
      }
      expect(levelForXp(threshold + 1), `just above level ${level}`).toBe(level);
    }
  });

  it("is monotonic across a wide sweep", () => {
    let previous = 1;
    for (let xp = 0; xp <= 200000; xp += 7) {
      const level = levelForXp(xp);
      expect(level).toBeGreaterThanOrEqual(previous);
      previous = level;
    }
  });

  it("handles a huge total without overflowing", () => {
    expect(levelForXp(50_000_000)).toBe(1001);
    expect(levelForXp(xpForLevel(10000))).toBe(10000);
  });

  it("rejects non-finite totals", () => {
    expect(() => levelForXp(NaN)).toThrow(/finite/);
  });
});

describe("progressToNextLevel", () => {
  // A very common shortcut is `pct = totalXp / nextLevelXp`, which shows a
  // half-full bar the instant you level up. pct must be 0 at a level's start.
  it("is zero at the start of a level and approaches one at its end", () => {
    const atLevelStart = progressToNextLevel(200); // exactly level 3
    expect(atLevelStart.level).toBe(3);
    expect(atLevelStart.pct).toBe(0);
    expect(atLevelStart.xpIntoLevel).toBe(0);
    expect(atLevelStart.xpToNextLevel).toBe(250);
    expect(atLevelStart.levelSpan).toBe(250);

    const almostNext = progressToNextLevel(449);
    expect(almostNext.level).toBe(3);
    expect(almostNext.pct).toBeCloseTo(249 / 250);
    expect(almostNext.xpToNextLevel).toBe(1);
  });

  it("keeps pct within 0..1 for every total across many levels", () => {
    for (let xp = 0; xp <= 20000; xp += 13) {
      const progress = progressToNextLevel(xp);
      expect(progress.pct).toBeGreaterThanOrEqual(0);
      expect(progress.pct).toBeLessThanOrEqual(1);
      expect(progress.xpIntoLevel).toBeGreaterThanOrEqual(0);
      expect(progress.xpIntoLevel).toBeLessThan(progress.levelSpan);
      expect(progress.levelStartXp).toBe(xpForLevel(progress.level));
      expect(progress.nextLevelXp).toBe(xpForLevel(progress.level + 1));
      expect(progress.levelStartXp + progress.xpIntoLevel).toBe(xp);
    }
  });

  it("treats negative totals as zero rather than producing a negative bar", () => {
    const progress = progressToNextLevel(-500);
    expect(progress.level).toBe(1);
    expect(progress.pct).toBe(0);
    expect(progress.totalXp).toBe(0);
    expect(progress.xpToNextLevel).toBe(50);
  });

  it("survives a non-finite total", () => {
    const progress = progressToNextLevel(NaN);
    expect(progress.level).toBe(1);
    expect(progress.pct).toBe(0);
  });

  it("widens each level band as the curve steepens", () => {
    const spans = [1, 2, 3, 10, 50].map((level) => progressToNextLevel(xpForLevel(level)).levelSpan);
    for (let i = 1; i < spans.length; i++) expect(spans[i]).toBeGreaterThan(spans[i - 1]);
  });
});

describe("totalXpFromEvents", () => {
  it("sums the ledger", () => {
    const events: XpEvent[] = [{ amount: 10 }, { amount: 25 }, { amount: 5 }];
    expect(totalXpFromEvents(events)).toBe(40);
  });

  it("is zero for an empty ledger", () => {
    expect(totalXpFromEvents([])).toBe(0);
    expect(levelForXp(totalXpFromEvents([]))).toBe(1);
  });

  it("supports corrective negative entries (append-only, never deleted)", () => {
    const events: XpEvent[] = [
      { amount: 100, reason: "habit" },
      { amount: -100, reason: "undo: habit unchecked" },
      { amount: 50, reason: "task" },
    ];
    expect(totalXpFromEvents(events)).toBe(50);
  });

  it("ignores malformed entries rather than poisoning the total with NaN", () => {
    const events = [
      { amount: 10 },
      { amount: NaN },
      { amount: Infinity },
      { amount: "20" as unknown as number },
      { amount: 5 },
    ];
    expect(totalXpFromEvents(events)).toBe(15);
  });

  it("recomputes the same total regardless of order, including backfills", () => {
    const events: XpEvent[] = [
      { amount: 10, createdAt: "2024-03-03" },
      { amount: 20, createdAt: "2024-03-01" },
      { amount: 30, createdAt: "2024-03-02" },
    ];
    expect(totalXpFromEvents(events)).toBe(60);
    expect(totalXpFromEvents([...events].reverse())).toBe(60);
  });

  it("stays integral over a long ledger", () => {
    const events = Array.from({ length: 5000 }, () => ({ amount: 3 }));
    const total = totalXpFromEvents(events);
    expect(Number.isInteger(total)).toBe(true);
    expect(total).toBe(15000);
  });
});

describe("levelsGained", () => {
  it("reports the levels crossed by an award", () => {
    expect(levelsGained(49, 50)).toBe(1);
    expect(levelsGained(0, 449)).toBe(2);
    expect(levelsGained(50, 60)).toBe(0);
    expect(levelsGained(200, 199)).toBe(0); // never negative
  });
});

describe("xpForAction", () => {
  it("scales habit XP by difficulty, Habitica-style", () => {
    expect(xpForAction("habit_check", "trivial")).toBeLessThan(xpForAction("habit_check", "easy"));
    expect(xpForAction("habit_check", "easy")).toBeLessThan(xpForAction("habit_check", "medium"));
    expect(xpForAction("habit_check", "medium")).toBeLessThan(xpForAction("habit_check", "hard"));
    expect(xpForAction("habit_check", "easy")).toBe(10);
    expect(xpForAction("habit_check", "hard")).toBe(20);
  });

  it("defaults to easy", () => {
    expect(xpForAction("habit_check")).toBe(xpForAction("habit_check", "easy"));
  });

  it("always returns a positive integer, so the ledger stays exact", () => {
    const kinds = [
      "habit_check",
      "task_complete",
      "workout_logged",
      "challenge_day",
      "goal_milestone",
      "goal_complete",
      "note_created",
      "metric_logged",
    ] as const;
    const difficulties = ["trivial", "easy", "medium", "hard"] as const;
    for (const kind of kinds) {
      for (const difficulty of difficulties) {
        const xp = xpForAction(kind, difficulty);
        expect(Number.isInteger(xp), `${kind}/${difficulty} must be an integer`).toBe(true);
        expect(xp, `${kind}/${difficulty} must be positive`).toBeGreaterThan(0);
      }
    }
    // A trivial 3-XP action would round to 0.75; it must still award 1.
    expect(xpForAction("metric_logged", "trivial")).toBe(1);
  });

  it("rejects unknown kinds and difficulties at runtime", () => {
    expect(() => xpForAction("nope" as never)).toThrow(/Unknown XP action kind/);
    expect(() => xpForAction("habit_check", "impossible" as never)).toThrow(/Unknown difficulty/);
    expect(isXpActionKind("habit_check")).toBe(true);
    expect(isXpActionKind("nope")).toBe(false);
    expect(isXpActionKind(7)).toBe(false);
  });

  it("builds ledger entries that sum through totalXpFromEvents", () => {
    const events = [
      xpEventForAction("habit_check", "hard", { sourceType: "habit", sourceId: "h1" }),
      xpEventForAction("workout_logged"),
      xpEventForAction("challenge_day"),
    ];
    expect(events[0].sourceType).toBe("habit");
    expect(totalXpFromEvents(events)).toBe(20 + 25 + 20);
    expect(levelForXp(totalXpFromEvents(events))).toBe(2);
  });
});

describe("end to end", () => {
  it("takes a week of realistic activity to a plausible level", () => {
    const ledger: XpEvent[] = [];
    for (let day = 0; day < 7; day++) {
      ledger.push(xpEventForAction("habit_check", "medium"));
      ledger.push(xpEventForAction("task_complete"));
      if (day % 2 === 0) ledger.push(xpEventForAction("workout_logged"));
    }
    const total = totalXpFromEvents(ledger);
    expect(total).toBe(7 * 15 + 7 * 8 + 4 * 25);
    const progress = progressToNextLevel(total);
    expect(progress.level).toBe(levelForXp(total));
    expect(progress.totalXp).toBe(total);
    expect(progress.xpIntoLevel + progress.xpToNextLevel).toBe(progress.levelSpan);
  });
});

describe("habitXp", () => {
  it("pays part for part done, and more for a comeback", () => {
    expect(habitXp("easy", 10_000, 10_000)).toBe(10);
    expect(habitXp("easy", 8_000, 10_000)).toBe(8);
    expect(habitXp("trivial", 0.1, 10)).toBe(0);
    expect(habitXp("easy", 1, 1, true)).toBe(15);
    // Part done is part done, however long it has been.
    expect(habitXp("easy", 5, 10, true)).toBe(5);
  });
});
