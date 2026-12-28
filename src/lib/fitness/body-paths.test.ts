import { expect, it } from "vitest";
import { DETAIL, HAIR, HEAD, MUSCLE_SHAPES, OUTLINE } from "./body-paths";
import { MUSCLES } from "./muscles";

it("draws every muscle a workout can train, once in each view at most", () => {
  const drawn = Object.values(MUSCLE_SHAPES).map((shapes) => shapes.map(([slug]) => slug));
  for (const slugs of drawn) expect(new Set(slugs).size).toBe(slugs.length);
  expect(MUSCLES.filter((slug) => !drawn.flat().includes(slug))).toEqual([]);
});

it("closes every muscle, and has no broken numbers", () => {
  for (const [, d] of [...MUSCLE_SHAPES.front, ...MUSCLE_SHAPES.back]) expect(d).toMatch(/^M.*Z$/);
  const all = [OUTLINE, HEAD, ...Object.values(HAIR), ...Object.values(DETAIL).flat(), ...Object.values(MUSCLE_SHAPES).flat().map(([, d]) => d)];
  for (const d of all) expect(d).toMatch(/^[MLCZ0-9 .-]+$/);
});
