import { diffDays, shortDate, weekdayName, type DateString } from "@/lib/dates";

/** What to call the days on show: never more of them than the habit has been around for. */
export function historyLabel(first: DateString, today: DateString, shown: number): string {
  const ago = diffDays(today, first);
  if (ago + 1 >= shown) return `Last ${shown} days`;
  if (ago === 0) return "Started today";
  if (ago === 1) return "Since yesterday";
  // A week ago has today's name, so from there it's the date.
  if (ago < 7) return `Since ${weekdayName(first).replace(/^./, (c) => c.toUpperCase())}`;
  return `Since ${shortDate(first, { relativeTo: today })}`;
}
