import { FAMILIES } from "@/config/modules";
import type { SpineDay } from "@/lib/spine";

/**
 * A deliberately small reflection for Today. It reads the same calendar
 * spine as the visual above it, so the dashboard and Stats cannot disagree
 * about what counted as a recorded day.
 */
export function buildTodayPulse(days: SpineDay[]) {
  const recentDays = days.slice(-7);
  const today = recentDays.at(-1);

  return {
    daysTracked: recentDays.filter((day) => day.segments.length > 0).length,
    dayCount: recentDays.length,
    todayAreas: (today?.segments ?? []).map(
      (segment) => FAMILIES[segment.family].label,
    ),
  };
}
