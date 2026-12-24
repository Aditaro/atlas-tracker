import { expect, it } from "vitest";

import { LINES, lineFor, type Mood } from "./lines";

it("gives one line per day, and gets round to all of them", () => {
  for (const mood of Object.keys(LINES) as Mood[]) {
    const seen = new Set(Array.from({ length: 366 }, (_, i) => lineFor(mood, new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)).text));
    expect(seen.size, mood).toBe(LINES[mood].length);
    expect(lineFor(mood, "2026-12-23")).toBe(lineFor(mood, "2026-12-23"));
  }
});
