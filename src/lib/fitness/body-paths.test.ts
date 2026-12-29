import { expect, it } from "vitest";
import { FACETS } from "./body-paths";
import { MUSCLES } from "./muscles";

it("draws every muscle a workout can train", () => {
  const drawn = new Set(Object.values(FACETS).flat().map(([slug]) => slug));
  expect(MUSCLES.filter((slug) => !drawn.has(slug))).toEqual([]);
});

it("keeps every facet closed, whole and on its own half", () => {
  for (const [, points] of Object.values(FACETS).flat()) {
    expect(points).toMatch(/^\d+,\d+( \d+,\d+){2,}$/); // no minus sign: the other half is this one flipped
    for (const p of points.split(" ")) { const [x, y] = p.split(",").map(Number); expect(x).toBeLessThanOrEqual(110); expect(y).toBeLessThanOrEqual(424); }
  }
});
