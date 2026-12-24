import { describe, expect, it } from "vitest";

import { areaFor, nextTitle, summarise, titleFor } from "./progress";

const none = { spent: 0, freeDays: 0, perfectDays: 0 };

describe("summarise", () => {
  it("levels each area on its own and the whole on the sum", () => {
    const p = summarise({ body: 50, craft: 150 }, none);
    expect(p).toMatchObject({ level: 3, totalXp: 200, title: "Squire", coins: 200, freeDays: 2 });
    expect(p.areas.map((a) => a.level)).toEqual([2, 1, 2, 1]);
  });
  it("earns a free day every seven perfect days, less the ones used", () => {
    expect(summarise({}, { ...none, perfectDays: 6 }).freeDays).toBe(0);
    expect(summarise({}, { ...none, perfectDays: 15 }).freeDays).toBe(2);
    expect(summarise({}, { ...none, perfectDays: 15, freeDays: 1 }).freeDays).toBe(1);
  });
  it("spending takes coins, never a level, and never goes below nothing", () => {
    expect(summarise({ life: 60 }, { ...none, spent: 40 })).toMatchObject({ level: 2, coins: 20 });
    expect(summarise({ life: 10 }, { spent: 40, freeDays: 3, perfectDays: 0 })).toMatchObject({ coins: 0, freeDays: 0 });
  });
});

it("titles rise with the level", () => {
  expect([1, 2, 3, 8, 99].map(titleFor)).toEqual(["Page", "Page", "Squire", "Knight", "Legend"]);
  expect(nextTitle(1)).toEqual([3, "Squire"]);
  expect(nextTitle(30)).toBeNull();
});

it("guesses the area from a habit's name", () => {
  expect(["10k steps", "Solve a LeetCode problem", "Read 10 pages", "Call home"].map(areaFor)).toEqual(["body", "craft", "mind", "life"]);
});
