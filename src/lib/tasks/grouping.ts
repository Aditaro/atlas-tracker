/**
 * grouping.ts — how a flat task list becomes a screen you can act on.
 *
 * A list sorted only by date makes you read all of it to find the two things
 * that matter today. The buckets here answer one question in order: what is
 * late, what is for today, what is coming, and what has no date at all.
 *
 * BROWSER-PORTABLE — no db, no drizzle, no node builtins.
 */
import {
  addDays,
  compareDates,
  diffDays,
  endOfWeek,
  type DateString,
} from "@/lib/dates";

export const PRIORITIES = ["none", "low", "medium", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];

/** Highest first — the order a list should read in. */
const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

export type BucketKey =
  | "overdue"
  | "today"
  | "tomorrow"
  | "this_week"
  | "later"
  | "someday";

export const BUCKET_LABELS: Record<BucketKey, string> = {
  overdue: "Late",
  today: "Today",
  tomorrow: "Tomorrow",
  this_week: "This week",
  later: "Later",
  someday: "No date",
};

export type BucketableTask = {
  id: string;
  scheduledFor: DateString | null;
  priority: Priority;
  sort: number;
};

/**
 * Which bucket a task falls in.
 *
 * "Late" is deliberately its own bucket rather than folded into Today. A task
 * you meant to do on Tuesday is a different thing from one you planned for
 * this morning, and merging them hides how long something has been slipping.
 */
export function bucketFor(
  task: { scheduledFor: DateString | null },
  today: DateString,
): BucketKey {
  if (!task.scheduledFor) return "someday";
  const cmp = compareDates(task.scheduledFor, today);
  if (cmp < 0) return "overdue";
  if (cmp === 0) return "today";
  if (task.scheduledFor === addDays(today, 1)) return "tomorrow";
  // Rest of the current week, Monday-start, matching the app's other week logic.
  return compareDates(task.scheduledFor, endOfWeek(today)) <= 0
    ? "this_week"
    : "later";
}

/** The order buckets appear on screen. */
export const BUCKET_ORDER: BucketKey[] = [
  "overdue",
  "today",
  "tomorrow",
  "this_week",
  "later",
  "someday",
];

export type Bucket<T> = { key: BucketKey; label: string; tasks: T[] };

/**
 * Group open tasks into buckets, each sorted by date, then priority, then the
 * user's own order. Empty buckets are dropped — a heading over nothing is a
 * heading you learn to skip.
 */
export function bucketTasks<T extends BucketableTask>(
  tasks: readonly T[],
  today: DateString,
): Bucket<T>[] {
  const byBucket = new Map<BucketKey, T[]>();
  for (const task of tasks) {
    const key = bucketFor(task, today);
    const bucket = byBucket.get(key);
    if (bucket) bucket.push(task);
    else byBucket.set(key, [task]);
  }

  return BUCKET_ORDER.flatMap((key) => {
    const bucketTasks = byBucket.get(key);
    if (!bucketTasks || bucketTasks.length === 0) return [];
    return [{ key, label: BUCKET_LABELS[key], tasks: bucketTasks.sort(compareTasks) }];
  });
}

/**
 * Date first, then priority, then the user's own order.
 *
 * Priority before date would put an urgent task due next month above an
 * ordinary one due today, which is not what "urgent" means to anyone.
 */
export function compareTasks(a: BucketableTask, b: BucketableTask): number {
  if (a.scheduledFor && b.scheduledFor) {
    const byDate = compareDates(a.scheduledFor, b.scheduledFor);
    if (byDate !== 0) return byDate;
  } else if (a.scheduledFor !== b.scheduledFor) {
    // A dated task outranks an undated one wherever the two meet.
    return a.scheduledFor ? -1 : 1;
  }

  const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (byPriority !== 0) return byPriority;
  return a.sort - b.sort;
}

/**
 * How late something is, in words. Null when it is not late.
 *
 * Neutral wording on purpose: the app's tone is that a missed day is a fact,
 * not a failure, and "5 days overdue" in red is how a task list becomes a
 * thing you avoid opening.
 */
export function lateness(
  scheduledFor: DateString | null,
  today: DateString,
): string | null {
  if (!scheduledFor || compareDates(scheduledFor, today) >= 0) return null;
  const days = diffDays(today, scheduledFor);
  if (days === 1) return "since yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "last week";
  if (days < 400) return `${Math.floor(days / 7)} weeks ago`;
  return "a long time ago";
}
