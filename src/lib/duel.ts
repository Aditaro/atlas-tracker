import { dayOfWeek, type DateString } from "@/lib/dates";

/** One opponent for each day of the week, Sunday first. */
export const FOES = ["Ronin", "Pawn", "Knight", "Bishop", "Rook", "Queen", "King"] as const;
export type Foe = (typeof FOES)[number];

export const foeFor = (date: DateString): Foe => FOES[dayOfWeek(date)];

/**
 * The day as a duel: each thing planned is a strike, and part done lands part of one.
 * Only the opponent has health. A day you miss costs you nothing.
 */
export function duel(done: number[]): { total: number; left: number; health: number } {
  const total = done.length;
  const landed = done.reduce((sum, d) => sum + Math.min(1, Math.max(0, d)), 0);
  return { total, left: done.filter((d) => d < 1).length, health: total ? 1 - landed / total : 1 };
}
