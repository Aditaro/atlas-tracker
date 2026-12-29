import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { STORY_IDS } from "@/lib/story/types";

/** The colours used from Sanzo Wada's "A Dictionary of Color Combinations", and the numbered combinations each is in. */
const BOOK: Record<string, { name: string; in: number[] }> = {
  "#f58e84": { name: "Coral Red", in: [92, 123, 320, 332] },
  "#f48067": { name: "Grenadine Pink", in: [6, 21, 112, 166, 193, 201, 230, 300, 315, 341] },
  "#ae5224": { name: "Burnt Sienna", in: [198, 242, 263, 285, 286, 297, 312, 333, 343] },
  "#ab544d": { name: "Ochre Red", in: [199, 283] },
  "#c53c69": { name: "Indian Lake", in: [299, 331] },
  "#a62c37": { name: "Carmine Red", in: [35, 51, 104, 130, 181, 200, 221, 228, 233, 237, 245, 338] },
  "#fdbf68": { name: "Cream Yellow", in: [122, 192, 215, 226, 267, 278, 294, 295, 300, 302, 304, 311, 329, 342] },
  "#d8a37b": { name: "Ochraceous Salmon", in: [32, 71, 121, 186, 217, 220, 223, 238, 296, 339] },
  "#cab356": { name: "Pyrite Yellow", in: [239, 250, 255, 287] },
  "#f37420": { name: "Orange", in: [7, 46, 141, 144, 149, 256, 272] },
  "#bc892b": { name: "Khaki", in: [129, 146, 159, 236, 248] },
  "#71502f": { name: "Pale Raw Umber", in: [26, 73, 160, 234, 296] },
  "#00b49b": { name: "Sea Green", in: [17, 21, 58, 86, 133, 250, 260, 284, 291, 340, 347] },
  "#1a7444": { name: "Diamine Green", in: [38, 146, 217, 242, 251, 313] },
  "#bce4e5": { name: "Nile Blue", in: [25, 250, 268, 302, 306, 330, 345] },
  "#97acc8": { name: "Salvia Blue", in: [29, 129, 135, 139, 142, 188, 209, 212, 237, 272, 294, 321, 330] },
  "#96d1aa": { name: "Cobalt Green", in: [156, 188, 201, 202, 230, 271, 281, 282, 290, 291, 308, 333] },
  "#78cdd0": { name: "Calamine Blue", in: [20, 41, 65, 159, 176, 255, 261, 287, 291, 300] },
  "#006eb8": { name: "Blue", in: [49, 51, 88, 143, 154, 186, 191, 215, 257, 267, 295, 333] },
  "#007190": { name: "Antwarp Blue", in: [85, 106, 114, 140, 163, 172, 208, 244, 258, 281, 299, 302, 334] },
  "#547076": { name: "Dark Medici Blue", in: [160, 224, 241, 249] },
  "#004f46": { name: "Dusky Green", in: [94, 219, 225, 278, 284, 318, 332, 338] },
  "#1c4286": { name: "Deep Lyons Blue", in: [22, 38, 101, 126, 179, 199, 236, 247, 314, 344] },
  "#b5b1d8": { name: "Grayish Lavender - A", in: [8, 15, 159, 177, 218, 248, 307] },
  "#ca92a8": { name: "Laelia Pink", in: [20, 254, 280, 337] },
  "#a36aa5": { name: "Aconite Violet", in: [43, 64, 90, 187, 220, 257, 269, 301, 307, 324, 344] },
  "#6450a1": { name: "Blue Violet", in: [116, 175, 196, 322, 345] },
  "#713b4c": { name: "Violet Carmine", in: [337] },
};
const inBook = (hex: string) => hex in BOOK;
const combined = (a: string, b: string) => BOOK[a]?.in.some((n) => BOOK[b]?.in.includes(n)) ?? false;

const css = readFileSync("src/app/globals.css", "utf8");
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test.each(STORY_IDS)("the look of %s can be read, light and dark", (id) => {
  const block = css.match(new RegExp(`\\[data-tale="${id}"\\] \\{\\n([^}]*)`))![1];
  const ink = Object.fromEntries([...block.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(([, k, l, d]) => [k, [l, d]]));
  expect(inBook(ink.accent[0]), `light accent of ${id}`).toBe(true);
  expect(combined(ink.accent[0], ink.accent[1]), `the accents of ${id} share a combination`).toBe(true);
  const families = ["f-body", "f-mind", "f-money", "f-habits", "f-tasks", "f-life", "critical", "spark"].map((k) => [k, [css.match(new RegExp(`--${k}: (#\\w{6})`))![1], css.slice(css.indexOf("color-scheme: dark")).match(new RegExp(`--${k}: (#\\w{6})`))![1]]] as const);
  for (const mode of [0, 1]) {
    for (const ground of ["bg", "surface", "surface-2"]) {
      for (const text of ["text", "text-secondary", "text-muted", "accent"]) expect(contrast(ink[text][mode], ink[ground][mode]), `${text} on ${ground}, ${mode ? "dark" : "light"}`).toBeGreaterThanOrEqual(4.5);
      for (const [name, hue] of families) expect(contrast(hue[mode], ink[ground][mode]), `${name} on ${ground}, ${mode ? "dark" : "light"}`).toBeGreaterThanOrEqual(4.2);
    }
    expect(contrast(ink["accent-ink"][mode], ink.accent[mode])).toBeGreaterThanOrEqual(4.5);
  }
});

test("the plain look, every section and every chart colour come from the book", () => {
  const plain = css.slice(css.indexOf(":root {"), css.indexOf("@theme inline"));
  const colours = [...plain.matchAll(/--(f-\w+|good|warn|critical|spark|accent|s\d): (#\w{6})/g)];
  expect(colours.length).toBe(51);
  for (const [, name, hex] of colours) expect(inBook(hex), `${name} ${hex}`).toBe(true);
  const accents = colours.filter(([, name]) => name === "accent").map(([, , hex]) => hex);
  expect(combined(accents[0], accents[1])).toBe(true);
  for (const [i, ground] of [plain, plain.slice(plain.indexOf("color-scheme: dark"))].entries()) {
    const at = (name: string) => ground.match(new RegExp(`--${name}: (#\\w{6})`))![1];
    for (const on of ["bg", "surface", "surface-2"]) for (const ink of ["text", "text-secondary", "text-muted", "accent", "f-body", "f-mind", "f-money", "f-habits", "f-tasks", "f-life", "critical", "spark"]) expect(contrast(at(ink), at(on)), `${ink} on ${on}, ${i ? "dark" : "light"}`).toBeGreaterThanOrEqual(ink.startsWith("text") || ink === "accent" ? 4.5 : 4.2);
  }
});
