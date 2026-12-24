/**
 * links.ts — where tapping a calendar entry should take you.
 *
 * The calendar is a lens, not an owner: nothing lives here, so every row has
 * to lead back to the module that holds it. A row you cannot follow is a row
 * that makes you go and find the thing yourself.
 *
 * BROWSER-PORTABLE.
 */
export type CalendarSource =
  | "event"
  | "task"
  | "habit_log"
  | "transaction"
  | "workout"
  | "note"
  | "challenge_day"
  | "metric_point"
  | "food_entry"
  | "study_session";

/**
 * The route for one entry, or null when the module has no screen for it yet.
 *
 * `parentId` is used where the interesting page is the PARENT — one habit log
 * has nothing to show, but the habit it belongs to has a year of them.
 */
export function hrefForItem(
  source: CalendarSource,
  sourceId: string,
  parentId: string | null,
): string | null {
  switch (source) {
    case "task":
      return `/tasks/${sourceId}`;
    case "transaction":
      return `/finance/${sourceId}`;
    case "workout":
      return `/fitness/${sourceId}`;
    case "habit_log":
      // The log is one square; the habit is the story.
      return parentId ? `/habits/${parentId}` : "/habits";
    case "food_entry":
      return "/food/log";
    case "metric_point":
      return "/fitness/body";
    case "note":
      return "/notes";
    case "challenge_day":
      return "/challenges";
    case "study_session":
      return `/study/${sourceId}`;
    case "event":
      return `/calendar/${sourceId}`;
  }
}

/** Singular noun for one entry, used in the day list's secondary line. */
export const SOURCE_NOUNS: Record<CalendarSource, string> = {
  event: "Event",
  task: "Task",
  habit_log: "Habit",
  transaction: "Money",
  workout: "Workout",
  note: "Note",
  challenge_day: "Challenge",
  metric_point: "Measurement",
  food_entry: "Food",
  study_session: "Focus",
};
