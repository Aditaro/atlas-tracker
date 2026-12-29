import type { Fight } from "@/lib/story/rules";
import type { Boss } from "@/lib/story/types";

/** What the boss says now. It changes as its health drops. */
export const lineOf = (says: Boss["says"], { full, lost }: Pick<Fight, "full" | "lost">, left: number) =>
  left <= 0 ? says.beaten : left <= full / 4 ? says.low : left <= full / 2 ? says.half : lost ? says.again : says.start;

export const daysText = (n: number) => `${n} day${n === 1 ? "" : "s"} left`;
