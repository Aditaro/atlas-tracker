/**
 * Pixel drawings as text. A drawing is rows of letters, one letter per ink:
 * H light, W body, S shade, K dark cut, A scarf, B scarf shade, E eyes, Y flame heart, F flame, R ember, O rim. A dot is nothing.
 */
export type Rows = string[];

export const art = (s: string): Rows => s.trim().split("\n").map((row) => row.trim());
export const flipX = (rows: Rows): Rows => {
  const w = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => [...r.padEnd(w, ".")].reverse().join(""));
};
export const flipY = (rows: Rows): Rows => [...rows].reverse();
/** Laid on its side. */
export const turn = (rows: Rows): Rows => [...rows[0]].map((_, x) => rows.map((row) => row[x]).reverse().join(""));
export const lean = (rows: Rows, by: number): Rows => rows.map((row, y) => {
  const n = Math.round(((rows.length - 1 - y) / rows.length) * by);
  return ".".repeat(n) + row + ".".repeat(by - n);
});
/** Breaks up into dust; `by` from 0 to 8. */
export const thin = (rows: Rows, by: number): Rows => rows.map((row, y) => [...row].map((c, x) => (((x * 73) ^ (y * 151)) % 11) % 8 < by ? "." : c).join(""));

type Part = [rows: Rows, x: number, y: number, rim?: 1 | 0];

/** Lays parts on a w by h sheet, later ones on top. With `rim`, a part first clears a pixel around itself, so white on white still reads. */
export function lay(w: number, h: number, ...parts: Part[]): Rows {
  const grid = Array.from({ length: h }, () => Array<string>(w).fill("."));
  const put = (rows: Rows, x: number, y: number, ink?: string) => rows.forEach((row, j) => [...row].forEach((c, i) => {
    if (c !== "." && c !== "O" && grid[y + j]?.[x + i]) grid[y + j][x + i] = ink ?? c;
  }));
  for (const [rows, x, y, rim] of parts) {
    if (rim) for (const [i, j] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) put(rows, x + i, y + j, "O");
    put(rows, x, y);
  }
  return grid.map((r) => r.join(""));
}
export const rimmed = (w: number, h: number, ...parts: Part[]): Rows => lay(w, h, [lay(w, h, ...parts), 0, 0, 1]);

/** An opponent. Every frame is the same size, at most 60 wide and 48 high, facing left, standing on its bottom row. */
export type Foe = {
  frames: Rows[];
  /** Frame numbers, played in order. `fall` stops on its last one: asleep, sat down or switched off, never hurt. */
  idle: number[]; hit: number[]; attack: number[]; fall: number[];
  /** How far from the right edge it stands. Default 0. */
  inset?: number;
};
/** The world behind the fight: 96 wide, 56 high, quiet inks only (`far`, `line`, `lit`), and those of its sky (`glow` to `cone`). */
export type Backdrop = { rects: { ink: "far" | "farther" | "line" | "lit" | "glow" | "mist" | "ash" | "star" | "cone"; x: number; y: number; w: number; h: number; blink?: 1 }[] };
export type StoryArt = { backdrop: Backdrop; foes: Record<string, Foe> };
