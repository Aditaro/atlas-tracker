import { ratio } from "./shared";

/**
 * Completion rate across every habit, weighted by scheduled/completed counts
 * SUMMED across habits — not an average of each habit's own rate.
 *
 * A habit started yesterday at 1/1 must not outweigh one at 90/100: averaging
 * the two rates gives that brand-new habit equal say over the whole card's
 * number. Summing the counts first gives each scheduled day equal weight
 * instead, which is what "completion rate" should mean.
 */
export function aggregateHabitCompletion(
  habits: readonly { scheduledCount: number; completedCount: number }[],
): { rate: number; scheduledCount: number; completedCount: number } {
  const scheduledCount = habits.reduce((sum, h) => sum + h.scheduledCount, 0);
  const completedCount = habits.reduce((sum, h) => sum + h.completedCount, 0);
  return { rate: ratio(completedCount, scheduledCount), scheduledCount, completedCount };
}

/** The longest streak currently running across all habits. */
export function longestActiveStreak(
  habits: readonly { currentStreak: number }[],
): number {
  return habits.reduce((max, h) => Math.max(max, h.currentStreak), 0);
}
