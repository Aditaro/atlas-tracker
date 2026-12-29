import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { STORY_IDS } from "@/lib/story/types";

const css = readFileSync("src/app/globals.css", "utf8");
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test.each(STORY_IDS)("the look of %s can be read, light and dark", (id) => {
  const block = css.match(new RegExp(`\\[data-tale="${id}"\\] \\{\\n([^}]*)`))![1];
  const ink = Object.fromEntries([...block.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(([, k, l, d]) => [k, [l, d]]));
  const families = ["f-body", "f-mind", "f-money", "f-habits", "f-tasks", "f-life", "critical", "spark"].map((k) => [k, [css.match(new RegExp(`--${k}: (#\\w{6})`))![1], css.slice(css.indexOf("color-scheme: dark")).match(new RegExp(`--${k}: (#\\w{6})`))![1]]] as const);
  for (const mode of [0, 1]) {
    for (const ground of ["bg", "surface", "surface-2"]) {
      for (const text of ["text", "text-secondary", "text-muted", "accent"]) expect(contrast(ink[text][mode], ink[ground][mode]), `${text} on ${ground}, ${mode ? "dark" : "light"}`).toBeGreaterThanOrEqual(4.5);
      for (const [name, hue] of families) expect(contrast(hue[mode], ink[ground][mode]), `${name} on ${ground}, ${mode ? "dark" : "light"}`).toBeGreaterThanOrEqual(4.2);
    }
    expect(contrast(ink["accent-ink"][mode], ink.accent[mode])).toBeGreaterThanOrEqual(4.5);
  }
});
