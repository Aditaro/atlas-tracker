/**
 * Browser-portable contracts for the first offline write slice.
 *
 * This deliberately supports one mutation only: a habit's value for one day.
 * The endpoint's `(habit_id, date)` uniqueness means replacing a queued entry
 * with the newest intended value is correct. Other endpoints must not join
 * this outbox until they have an equally explicit replay contract.
 */
export type QueuedHabitLog = {
  id: string;
  key: string;
  kind: "habit-log";
  payload: {
    habitId: string;
    date: string;
    value: number;
    logId: string;
  };
  createdAt: number;
};

export function habitLogKey(habitId: string, date: string) {
  return `habit-log:${habitId}:${date}`;
}

/** A received 4xx is permanent; network and server failures may recover. */
export function classifyHabitReplayStatus(status: number): "retry" | "discard" | "reauth" {
  if (status === 401 || status === 403) return "reauth";
  return status >= 500 ? "retry" : "discard";
}

/** Latest intent wins for a value that is unique per habit/day. */
export function replaceQueuedHabitLog(
  entries: QueuedHabitLog[],
  entry: QueuedHabitLog,
): QueuedHabitLog[] {
  return [...entries.filter((item) => item.key !== entry.key), entry].sort(
    (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  );
}
