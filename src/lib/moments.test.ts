import { describe, expect, it } from "vitest";
import { countMoment, habitMoment, isNumber, sortOut, streakMoment } from "@/lib/moments";

const habit = { id: "h", name: "Read", area: "mind", kind: "build", currentStreak: 22, streakUnit: "day" } as const;
describe("full-screen moments", () => {
  it("come at certain numbers, each with its own scene", () => {
    expect(streakMoment(6)).toBeNull();
    expect([7, 30, 99, 100, 364, 365].map((n) => streakMoment(n)!.scene)).toEqual(["stars", "moon", "gates", "cuts", "cuts", "year"]);
    expect(habitMoment(habit)).toMatchObject({ key: "habit:h:21", scene: "circle", tier: 2, title: "days in a row: Read" });
    expect(habitMoment({ ...habit, streakUnit: "week", currentStreak: 4 })!.title).toBe("weeks in a row: Read");
    expect(habitMoment({ ...habit, kind: "break" })).toMatchObject({ scene: "chain", title: "days clear: Read" });
    expect(countMoment("workouts", 9)).toBeNull();
    expect(countMoment("problems", 5000)!.n).toBe(2000);
    expect(streakMoment(1200)!.key).toBe("streak:1000");
    expect([streakMoment(7)!, countMoment("problems", 10)!, { ...streakMoment(7)!, big: "Level 16" }].map(isNumber)).toEqual([true, true, false]);
  });
  it("play once, start quiet, and play again when earned again", () => {
    const week = streakMoment(7)!, month = streakMoment(30)!;
    const first = sortOut([week], null, "2026-01-07");
    expect(first).toEqual({ fresh: [], seen: { "streak:7": "2026-01-07" } });
    expect(sortOut([week], first.seen, "2026-01-08").fresh).toEqual([]);
    expect(sortOut([month], first.seen, "2026-01-30")).toEqual({ fresh: [month], seen: { "streak:30": "2026-01-30" } });
    // A mis-tap that drops a streak below its step doesn't play the step under it, then or after.
    const at30 = { "streak:30": "2026-01-30" }, dropped = sortOut([week], at30, "2026-01-30");
    expect(dropped.fresh).toEqual([]);
    expect(sortOut([month], dropped.seen, "2026-01-30").fresh).toEqual([]);
    expect(sortOut([week], dropped.seen, "2026-02-02").fresh).toEqual([]);
    // Undone and done again the same day is not a second time. Lost, and earned back later, is.
    const undone = sortOut([], first.seen, "2026-01-07").seen, lost = sortOut([], first.seen, "2026-01-09").seen;
    const goal = { ...week, key: "goal:0b0e2f0c-1111-4222-8333-444455556666" };
    const ten = countMoment("workouts", 10)!, fifty = countMoment("workouts", 50)!, after = sortOut([ten], sortOut([fifty], {}, "2026-01-07").seen, "2026-01-08").seen; // one deleted
    expect(sortOut([fifty], after, "2026-01-12").fresh).toEqual([]);
    expect(sortOut([goal], sortOut([], sortOut([goal], {}, "2026-01-07").seen, "2026-01-09").seen, "2026-01-12").fresh).toEqual([]);
    expect(sortOut([week], undone, "2026-01-07").fresh).toEqual([]);
    expect(sortOut([week], lost, "2026-01-16").fresh).toEqual([week]);
  });
  it("never queue more than three, and remember the rest as seen", () => {
    const many = [7, 21, 50, 100].map((n) => habitMoment({ ...habit, id: `${n}`, currentStreak: n })!);
    const { fresh, seen } = sortOut(many, {}, "2026-01-01");
    expect(fresh).toHaveLength(3);
    expect(Object.keys(seen)).toHaveLength(4);
  });
});
