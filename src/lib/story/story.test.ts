import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { damage, fight, habitShare, nextUp, type StoryDay } from "./rules";
import { ART } from "@/components/story/art";
import { STORY_IDS, type Scene, type Story } from "./types";

const START = "2026-03-01";
const days = (n: number, of: Partial<StoryDay> = {}): StoryDay[] => Array.from({ length: n }, (_, i) => ({ date: addDays(START, i), habits: 1, others: 0, logged: true, ...of }));

describe("a day's work", () => {
  it("counts habits that were due, and ones done anyway", () => {
    expect(habitShare([])).toBeNull();
    expect(habitShare([{ progress: 0, due: false }])).toBeNull();
    expect(habitShare([{ progress: 1, due: true }, { progress: 0, due: true }, { progress: 0, due: false }, { progress: 1, due: false }])).toBeCloseTo(2 / 3);
  });
  it("is 0 to 10, and showing up always lands something", () => {
    expect(damage({ habits: 1, others: 5, logged: true })).toBe(10);
    expect(damage({ habits: 0.8, others: 0, logged: true })).toBe(10);
    expect(damage({ habits: 0.4, others: 1, logged: true })).toBe(8);
    expect(damage({ habits: null, others: 1, logged: true })).toBe(3);
    expect(damage({ habits: 0.01, others: 0, logged: true })).toBe(3);
    expect(damage({ habits: null, others: 0, logged: false })).toBe(0);
  });
});

describe("a fight", () => {
  it("ends when health runs out, today included", () => {
    expect(fight(days(2), addDays(START, 1), 0)).toMatchObject({ before: 20, left: 10, lost: 0, daysLeft: 6 });
    expect(fight(days(3), addDays(START, 2), 0).left).toBe(0);
    expect(fight(days(3), addDays(START, 9), 0)).toMatchObject({ before: 0, left: 0 });
  });
  it("doesn't lose a try to days with nothing on them", () => {
    const quiet = days(30, { habits: null, logged: false });
    expect(fight(quiet, addDays(START, 29), 1)).toMatchObject({ left: 45, lost: 0, daysLeft: 7 });
  });
  it("comes back weaker after seven days, but not before today is over", () => {
    const small = (n: number) => days(n, { habits: 0.1 });
    expect(fight(small(7), addDays(START, 6), 1)).toMatchObject({ left: 24, lost: 0, daysLeft: 1 });
    expect(fight(small(7), addDays(START, 7), 1)).toMatchObject({ full: 35, left: 35, lost: 1, daysLeft: 7 });
  });
  it("is always won in the end by someone who only just shows up", () => {
    for (const arc of [0, 1]) expect(fight(days(40, { habits: null, others: 1 }), addDays(START, 40), arc).left).toBe(0);
  });
});

it("opens a chapter after a week with four logged days, and never past a standing boss", () => {
  const at = { step: 1, total: 12, won: false, openedOn: START, today: addDays(START, 7), logged: 4 };
  expect(nextUp(at)).toEqual({ state: "ready" });
  expect(nextUp({ ...at, today: addDays(START, 5) })).toEqual({ state: "wait", days: 2, logged: 4 });
  expect(nextUp({ ...at, logged: 2 })).toEqual({ state: "wait", days: 0, logged: 2 });
  expect(nextUp({ ...at, step: 4 })).toEqual({ state: "boss" });
  expect(nextUp({ ...at, step: 4, won: true })).toEqual({ state: "ready" });
  expect(nextUp({ ...at, step: 12, won: true })).toEqual({ state: "end" });
});

describe.each(STORY_IDS)("the words of %s", (id) => {
  const raw = readFileSync(new URL(`../../content/story/${id}.json`, import.meta.url), "utf8"), story = JSON.parse(raw) as Story;
  const words = (s: Scene) => s.text.join(" ").split(/\s+/).length;
  it("are all there, short, and plain", () => {
    expect(story.id).toBe(id);
    expect(raw).not.toMatch(/[—–]/);
    expect(new Set(story.arcs.map((a) => a.boss.id)).size).toBe(story.arcs.length);
    for (const { chapters, boss } of story.arcs) {
      expect(chapters).toHaveLength(4);
      for (const c of chapters) { expect(c.title && c.last).toBeTruthy(); expect(words(c)).toBeGreaterThanOrEqual(40); expect(words(c)).toBeLessThanOrEqual(90); }
      for (const s of [boss.win, boss.lose, boss.loseAgain]) { expect(s.last).toBeTruthy(); expect(words(s)).toBeLessThanOrEqual(100); }
      for (const line of [boss.name, boss.how, ...["start", "half", "low", "again", "beaten"].map((k) => boss.says[k as keyof typeof boss.says])]) expect(line).toBeTruthy();
    }
    for (const s of [story.away, story.rest, story.waiting]) { expect(s.last).toBeTruthy(); expect(words(s)).toBeLessThanOrEqual(100); }
  });
});

it.each(STORY_IDS)("every boss of %s is drawn, frame for frame", (id) => {
  const story = JSON.parse(readFileSync(new URL(`../../content/story/${id}.json`, import.meta.url), "utf8")) as Story;
  for (const { boss } of story.arcs) {
    const foe = ART[id].foes[boss.id], [w, h] = [foe.frames[0][0].length, foe.frames[0].length];
    expect([w <= 60, h <= 48]).toEqual([true, true]);
    for (const f of foe.frames) { expect(f).toHaveLength(h); for (const row of f) expect(row).toMatch(new RegExp(`^[HWSKABEYFRO.]{${w}}$`)); }
    for (const n of [...foe.idle, ...foe.hit, ...foe.attack, ...foe.fall]) expect(foe.frames[n]).toBeDefined();
  }
});
