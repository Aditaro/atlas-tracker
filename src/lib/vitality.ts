import type { DayCell } from "@/lib/streaks";

/**
 * A small, derived counterpart to Habitica's health bar.
 *
 * It is deliberately not stored HP: nothing can permanently damage it, it
 * does not cost anything to recover, and today is excluded until the day is
 * over. It simply answers "how supported has your routine been lately?"
 */
export type Vitality = {
  score: number;
  scheduled: number;
  completed: number;
  label: "building" | "steady" | "strong";
};

export function habitVitality(
  habitDays: readonly (readonly DayCell[])[],
  today: string,
): Vitality | null {
  let scheduled = 0;
  let completed = 0;
  for (const days of habitDays) {
    for (const day of days) {
      // Today's incomplete checkbox is an invitation, never a deduction.
      if (day.date >= today) continue;
      if (day.status !== "completed" && day.status !== "missed") continue;
      scheduled++;
      if (day.status === "completed") completed++;
    }
  }
  if (scheduled === 0) return null;
  const score = Math.round((completed / scheduled) * 100);
  return {
    score,
    scheduled,
    completed,
    label: score >= 80 ? "strong" : score >= 50 ? "steady" : "building",
  };
}
