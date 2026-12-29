import type { Backdrop } from "@/components/story/compose";
import type { StoryId } from "@/lib/story/types";

type Rect = Backdrop["rects"][number];
/** A round thing made of squares. */
const disc = (cx: number, cy: number, r: number): Rect[] => Array.from({ length: 2 * r }, (_, i) => {
  const half = Math.round(Math.sqrt(r * r - (i - r + 0.5) ** 2));
  return { ink: "glow", x: cx - half, y: cy - r + i, w: 2 * half, h: 1 };
});
const bits = (ink: Rect["ink"], ...at: [x: number, y: number, size: number][]): Rect[] => at.map(([x, y, size]) => ({ ink, x, y, w: size, h: size }));

/** What hangs over each world, drawn behind it, so no two look alike: steam and a furnace, a white sky and ash, stars and one street lamp. */
export const SKIES: Record<StoryId, Rect[]> = {
  burden: [...disc(66, 33, 17), ...bits("mist", [25, 30, 3], [28, 25, 4], [26, 19, 5], [30, 11, 6], [11, 33, 2], [9, 29, 3], [12, 24, 4])],
  twice: [...disc(18, 17, 15), ...bits("ash", [41, 5, 1], [50, 11, 2], [57, 3, 1], [64, 9, 1], [71, 4, 2], [78, 12, 1], [90, 3, 1], [93, 16, 2], [47, 20, 1], [36, 14, 1], [60, 17, 1], [6, 3, 1])],
  morning: [
    ...Array.from({ length: 17 }, (_, i): Rect => ({ ink: "cone", x: 83 - i, y: 14 + 2 * i, w: 4 + 2 * i, h: 2 })),
    ...bits("star", [4, 6, 1], [12, 13, 1], [19, 3, 1], [27, 8, 1], [31, 2, 1], [48, 6, 1], [52, 14, 1], [57, 3, 1], [66, 9, 1], [72, 4, 1], [79, 7, 1], [91, 3, 1], [37, 18, 1], [8, 20, 1]),
  ],
};
