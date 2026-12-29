import "server-only";

import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { habitLogs, habitSlips, habits } from "@/db/schema";
import { computeBreakHabitStats, type BreakHabitStats } from "@/lib/break-habits";
import { addDays, maxDate, toDateString, type DateString } from "@/lib/dates";
import { computeStreaks, type DayCell, type HabitSchedule } from "@/lib/streaks";
import { describeSchedule } from "@/lib/habits-shared";
import type { Area } from "@/lib/progress";
import { getDaysOff } from "@/lib/queries/rest";

/** Everything the habits list and detail screens read. */

export type HabitSummary = {
  id: string;
  name: string;
  description: string | null;
  kind: "build" | "break";
  breakMode: "quit" | "limit" | null;
  dailyCap: number | null;
  breakStats: BreakHabitStats | null;
  unit: string | null;
  targetValue: number;
  difficulty: "trivial" | "easy" | "medium" | "hard";
  area: Area;
  archived: boolean;
  schedule: HabitSchedule;
  scheduleLabel: string;
  currentStreak: number;
  longestStreak: number;
  streakUnit: "day" | "week";
  completionRate: number;
  /** Scheduled units elapsed in the window — the denominator behind `completionRate`. */
  scheduledCount: number;
  /** Scheduled units completed — the numerator behind `completionRate`. */
  completedCount: number;
  completedToday: boolean;
  /** Current civil day's raw amount; measured habits may be partially done. */
  todayValue: number;
  /** Most recent first is wrong for a heatmap — these are ascending. */
  recent: DayCell[];
};

/**
 * The first day this habit could possibly have been kept.
 *
 * Without it, every day between the window start and the habit's creation
 * counts as a MISS — which is both wrong and discouraging: a habit started in
 * February would show a year of failure and a completion rate to match.
 *
 * Takes the earliest of the first log and the created date, because seeded or
 * imported logs can predate the row itself.
 */
export function habitStartDate(
  createdAt: Date,
  logs: { date: DateString }[],
): DateString {
  const created = toDateString(createdAt);
  if (logs.length === 0) return created;
  let earliest = logs[0].date;
  for (const log of logs) if (log.date < earliest) earliest = log.date;
  return earliest < created ? earliest : created;
}

const DEFAULT_SCHEDULE: HabitSchedule = { kind: "daily" };

export function readSchedule(value: unknown): HabitSchedule {
  // Rows written before a schedule kind existed, or hand-edited ones, must not
  // crash a list page — fall back rather than throw.
  const parsed = value as HabitSchedule | null;
  return parsed && typeof parsed === "object" && "kind" in parsed
    ? parsed
    : DEFAULT_SCHEDULE;
}

export async function getHabits(
  userId: string,
  today: DateString,
  {
    includeArchived = false,
    historyDays = 120,
  }: { includeArchived?: boolean; historyDays?: number } = {},
): Promise<HabitSummary[]> {
  const rows = await db
    .select()
    .from(habits)
    .where(
      includeArchived
        ? eq(habits.userId, userId)
        : and(eq(habits.userId, userId), eq(habits.archived, false)),
    )
    .orderBy(asc(habits.archived), asc(habits.sort), asc(habits.createdAt));

  if (rows.length === 0) return [];

  // One query for all logs rather than N. habit_logs has no user_id — it
  // inherits scope from its habit — so the filter is by habit id.
  const breakHabitIds = rows.filter((h) => h.kind === "break").map((h) => h.id);
  const [off, logRows, slipRows] = await Promise.all([
    getDaysOff(userId),
    db
      .select({
        habitId: habitLogs.habitId,
        date: habitLogs.date,
        value: habitLogs.value,
      })
      .from(habitLogs)
      .where(
        and(
          inArray(
            habitLogs.habitId,
            rows.map((h) => h.id),
          ),
          // Long enough for a "longest ever" figure to be meaningful without
          // dragging the whole history onto a list page.
          gte(habitLogs.date, addDays(today, -730)),
        ),
      ),
    breakHabitIds.length > 0
      ? db
          .select({ habitId: habitSlips.habitId, date: habitSlips.date })
          .from(habitSlips)
          .where(inArray(habitSlips.habitId, breakHabitIds))
      : Promise.resolve([]),
  ]);

  const byHabit = new Map<string, { date: DateString; value: number }[]>();
  for (const log of logRows) {
    const list = byHabit.get(log.habitId) ?? [];
    list.push({ date: log.date, value: log.value ?? 1 });
    byHabit.set(log.habitId, list);
  }
  const slipsByHabit = new Map<string, { date: DateString }[]>();
  for (const slip of slipRows) {
    const list = slipsByHabit.get(slip.habitId) ?? [];
    list.push({ date: slip.date });
    slipsByHabit.set(slip.habitId, list);
  }

  return rows.map((habit) => {
    const schedule = readSchedule(habit.scheduleJson);
    const logs = byHabit.get(habit.id) ?? [];
    const slips = slipsByHabit.get(habit.id) ?? [];
    const target = habit.targetValue ?? 1;

    const startDate = habitStartDate(
      habit.createdAt,
      habit.kind === "break" ? slips : logs,
    );
    const breakStats =
      habit.kind === "break"
        ? computeBreakHabitStats(
            {
              mode: habit.breakMode ?? "quit",
              dailyCap: habit.dailyCap,
              startDate,
              today,
            },
            slips,
          )
        : null;
    const streak = breakStats
      ? null
      : computeStreaks(schedule, logs, {
          today,
          targetValue: target,
          startDate,
          skips: off(habit.id),
          // Never show a window that begins before the habit did.
          from: maxDate(addDays(today, -(historyDays - 1)), startDate),
          to: today,
        });

    return {
      id: habit.id,
      name: habit.name,
      description: habit.description,
      kind: habit.kind,
      breakMode: habit.breakMode,
      dailyCap: habit.dailyCap,
      breakStats,
      unit: habit.unit,
      targetValue: target,
      difficulty: habit.difficulty,
      area: habit.area,
      archived: habit.archived,
      schedule,
      scheduleLabel:
        habit.kind === "break"
          ? habit.breakMode === "limit"
            ? `Limit · ${habit.dailyCap} / day`
            : "Quit"
          : describeSchedule(schedule),
      currentStreak: breakStats?.currentCleanStreak ?? streak?.currentStreak ?? 0,
      longestStreak: breakStats?.bestStreak ?? streak?.longestStreak ?? 0,
      streakUnit: streak?.unit ?? "day",
      completionRate: habit.kind === "break" ? 0 : (streak?.completionRate ?? 0),
      // Break habits are not "scheduled completions"; counting them would drag
      // the Stats completion rate down for days with nothing to complete.
      scheduledCount: habit.kind === "break" ? 0 : (streak?.scheduledCount ?? 0),
      completedCount: habit.kind === "break" ? 0 : (streak?.completedCount ?? 0),
      completedToday: streak?.completedToday ?? false,
      todayValue:
        habit.kind === "build"
          ? (logs.find((log) => log.date === today)?.value ?? 0)
          : 0,
      recent: streak?.days ?? [],
    } satisfies HabitSummary;
  });
}

export async function getHabit(
  userId: string,
  habitId: string,
  today: DateString,
): Promise<HabitSummary | null> {
  const [habit] = await db
    .select()
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, userId)))
    .limit(1);

  if (!habit) return null;

  const logs =
    habit.kind === "build"
      ? await db
          .select({ date: habitLogs.date, value: habitLogs.value })
          .from(habitLogs)
          .where(eq(habitLogs.habitId, habitId))
          .orderBy(desc(habitLogs.date))
      : [];
  const slips =
    habit.kind === "break"
      ? await db
          .select({ date: habitSlips.date })
          .from(habitSlips)
          .where(eq(habitSlips.habitId, habitId))
      : [];

  const schedule = readSchedule(habit.scheduleJson);
  const target = habit.targetValue ?? 1;
  const cleanLogs = logs.map((l) => ({ date: l.date, value: l.value ?? 1 }));
  const startDate = habitStartDate(
    habit.createdAt,
    habit.kind === "break" ? slips : cleanLogs,
  );
  const breakStats =
    habit.kind === "break"
      ? computeBreakHabitStats(
          {
            mode: habit.breakMode ?? "quit",
            dailyCap: habit.dailyCap,
            startDate,
            today,
          },
          slips,
        )
      : null;
  const streak = breakStats
    ? null
    : computeStreaks(schedule, cleanLogs, {
        today,
        targetValue: target,
        startDate,
        skips: (await getDaysOff(userId))(habit.id),
        from: maxDate(addDays(today, -364), startDate),
        to: today,
      });

  return {
    id: habit.id,
    name: habit.name,
    description: habit.description,
    kind: habit.kind,
    breakMode: habit.breakMode,
    dailyCap: habit.dailyCap,
    breakStats,
    unit: habit.unit,
    targetValue: target,
    difficulty: habit.difficulty,
    area: habit.area,
    archived: habit.archived,
    schedule,
    scheduleLabel:
      habit.kind === "break"
        ? habit.breakMode === "limit"
          ? `Limit · ${habit.dailyCap} / day`
          : "Quit"
        : describeSchedule(schedule),
    currentStreak: breakStats?.currentCleanStreak ?? streak?.currentStreak ?? 0,
    longestStreak: breakStats?.bestStreak ?? streak?.longestStreak ?? 0,
    streakUnit: streak?.unit ?? "day",
    completionRate: habit.kind === "break" ? 0 : (streak?.completionRate ?? 0),
    // Break habits are not "scheduled completions"; counting them would drag
      // the Stats completion rate down for days with nothing to complete.
      scheduledCount: habit.kind === "break" ? 0 : (streak?.scheduledCount ?? 0),
    completedCount: habit.kind === "break" ? 0 : (streak?.completedCount ?? 0),
    completedToday: streak?.completedToday ?? false,
    todayValue:
      habit.kind === "build"
        ? (cleanLogs.find((log) => log.date === today)?.value ?? 0)
        : 0,
    recent: streak?.days ?? [],
  };
}
