import { expect, it } from "vitest";

import { LINES, lineFor, lineSeed, type Mood } from "./lines";

it("gives one line per day, and gets round to all of them", () => {
  for (const mood of Object.keys(LINES) as Mood[]) {
    const seen = new Set(Array.from({ length: 366 }, (_, i) => lineFor(mood, new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)).text));
    expect(seen.size, mood).toBe(LINES[mood].length);
    expect(lineFor(mood, "2026-12-23")).toBe(lineFor(mood, "2026-12-23"));
  }
});

it("keeps a line while you use Atlas, and moves on by the hour or when it is opened again", () => {
  const nine = Date.UTC(2026, 0, 1, 9), minute = 60_000, opened = nine - 5 * minute;
  expect(lineSeed(nine + 59 * minute, opened)).toBe(lineSeed(nine, opened));
  for (const mood of Object.keys(LINES) as Mood[]) {
    const now = lineFor(mood, lineSeed(nine, opened));
    expect(lineFor(mood, lineSeed(nine + 60 * minute, opened)), mood).not.toBe(now);
    const seen = new Set(Array.from({ length: 40 }, (_, i) => lineFor(mood, lineSeed(nine, opened + i * 7_000))));
    expect(seen.size, mood).toBe(LINES[mood].length);
  }
});
