/** The calendar by day, week or month: which days each one covers, what it's called, and what comes before and after. BROWSER-PORTABLE. */
import { addDays, addMonths, endOfWeek, isSameMonth, isValidDateString, monthLabel, shortDate, startOfMonth, startOfWeek, weekdayTitle, type DateString } from "@/lib/dates";
import { gridRange } from "@/lib/calendar/month";

export const VIEWS = { day: "Day", week: "Week", month: "Month" } as const;
export type View = keyof typeof VIEWS;

/** From the address: `?view=week&date=2026-12-29`. */
export function readView(params: Record<string, string | string[] | undefined>, today: DateString): { view: View; date: DateString } {
  const one = (key: string) => { const v = params[key]; return Array.isArray(v) ? v[0] : v; };
  const asked = one("view"), view = asked && Object.hasOwn(VIEWS, asked) ? (asked as View) : "month";
  const date = one("date");
  return { view, date: isValidDateString(date) ? date : today };
}

/** The days to load. A day brings its week, so the days beside it open at once. */
export const rangeOf = (view: View, date: DateString, weekStartsOn: number) =>
  view === "month" ? gridRange(date, { weekStartsOn }) : { from: startOfWeek(date, weekStartsOn), to: endOfWeek(date, weekStartsOn) };

/** One day, week or month along. A month you step into opens on its first day, or on today. */
export function step(view: View, date: DateString, by: 1 | -1, today: DateString): DateString {
  if (view !== "month") return addDays(date, view === "day" ? by : by * 7);
  const first = addMonths(startOfMonth(date), by);
  return isSameMonth(first, today) ? today : first;
}

export function viewLabel(view: View, date: DateString, today: DateString, weekStartsOn: number): string {
  if (view === "month") return monthLabel(date, { relativeTo: today });
  if (view === "week") { const { from, to } = rangeOf(view, date, weekStartsOn); return `${shortDate(from)} – ${shortDate(to, { relativeTo: today })}`; }
  const near = { [today]: "Today", [addDays(today, 1)]: "Tomorrow", [addDays(today, -1)]: "Yesterday" }[date];
  return `${near ?? weekdayTitle(date)}, ${shortDate(date, { relativeTo: today })}`;
}

export const hrefOf = (view: View, date: DateString) => `/calendar?view=${view}&date=${date}`;
