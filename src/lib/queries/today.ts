import "server-only";

import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  calendarItems,
  habitLogs,
  habits,
  insights as insightsTable,
} from "@/db/schema";
import {
  CALENDAR_SOURCE_TO_FAMILY,
  FAMILY_ORDER,
  INSIGHT_KIND_TO_FAMILY,
} from "@/config/modules";
import {
  addDays,
  startOfWeek,
  todayLocal,
  type DateString,
} from "@/lib/dates";
import { segmentLabel, type SpineDay } from "@/lib/spine";
import { computeStreaks, weekNeeds, type HabitSchedule } from "@/lib/streaks";
import { getDaysOff } from "@/lib/queries/rest";
import type { HabitRowData } from "@/components/today/habit-row";
import type { Insight } from "@/components/today/insight-card";

/**
 * Everything the Today dashboard reads.
 *
 * The spine comes straight out of the `calendar_items` view — one query
 * spanning every module — which is the whole reason that view exists.
 */

/** The user's own today, not the server's. */
export function userToday(timezone: string): DateString {
  // en-CA formats as YYYY-MM-DD, which is exactly our DateString shape.
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(
      new Date(),
    ) as DateString;
  } catch {
    return todayLocal();
  }
}

export async function getSpineDays(
  userId: string,
  today: DateString,
  dayCount = 30,
): Promise<SpineDay[]> {
  const from = addDays(today, -(dayCount - 1));

  const rows = await db
    .select({
      date: calendarItems.date,
      source: calendarItems.source,
      count: sql<number>`count(*)::int`,
    })
    .from(calendarItems)
    .where(
      and(
        eq(calendarItems.userId, userId),
        gte(calendarItems.date, from),
        lte(calendarItems.date, today),
      ),
    )
    .groupBy(calendarItems.date, calendarItems.source);

  // Several calendar sources fold into one family — challenge_day and
  // habit_log are both Habits, a workout and a body measurement are both
  // Body — so counts accumulate per family rather than per source.
  const byDate = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const familyKey = CALENDAR_SOURCE_TO_FAMILY[row.source];
    if (!familyKey) continue;
    const day = byDate.get(row.date) ?? new Map<string, number>();
    day.set(familyKey, (day.get(familyKey) ?? 0) + row.count);
    byDate.set(row.date, day);
  }

  // Every day in the window is emitted, including empty ones — a gap in the
  // spine is information, and the strip must not silently compress.
  const days: SpineDay[] = [];
  for (let i = dayCount - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const counts = byDate.get(date);
    days.push({
      date,
      segments: counts
        ? FAMILY_ORDER.filter((key) => counts.has(key)).map((key) => ({
            family: key,
            value: counts.get(key)!,
            label: segmentLabel(key, counts.get(key)!),
          }))
        : [],
    });
  }

  return days;
}

export async function getTodayHabits(
  userId: string,
  today: DateString,
): Promise<HabitRowData[]> {
  const rows = await db
    .select()
    .from(habits)
    .where(
      and(
        eq(habits.userId, userId),
        eq(habits.archived, false),
        eq(habits.kind, "build"),
      ),
    )
    .orderBy(habits.sort);

  if (rows.length === 0) return [];

  // One query for every habit's logs rather than N — this runs on every page
  // view, and a year of history per habit is still small.
  //
  // habit_logs carries no user_id (it inherits scope from its habit), so the
  // filter is by habit id. Without it this would read every user's logs.
  const [off, logRows] = await Promise.all([getDaysOff(userId), db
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
        gte(habitLogs.date, addDays(today, -400)),
      ),
    )]);

  const logsByHabit = new Map<string, { date: DateString; value: number }[]>();
  for (const log of logRows) {
    const list = logsByHabit.get(log.habitId) ?? [];
    list.push({ date: log.date, value: log.value ?? 1 });
    logsByHabit.set(log.habitId, list);
  }

  return rows.map((habit) => {
    const schedule = (habit.scheduleJson as HabitSchedule | null) ?? {
      kind: "daily",
    };
    const logs = logsByHabit.get(habit.id) ?? [];
    const target = habit.targetValue ?? 1;

    const streak = computeStreaks(schedule, logs, {
      today,
      targetValue: target,
      skips: off(habit.id),
    });

    const todaysValue = logs.find((l) => l.date === today)?.value ?? 0;

    // Weekly-quota habits report against this week rather than a streak: a
    // week in progress is never a completed unit, so the streak reads 0 even
    // when the habit is going well.
    let weekProgress: { done: number; target: number } | undefined;
    if (schedule.kind === "times_per_week") {
      const weekStart = startOfWeek(today, schedule.weekStartsOn ?? 1);
      weekProgress = {
        done: logs.filter(
          (l) => l.date >= weekStart && l.date <= today && l.value >= target,
        ).length,
        target: weekNeeds(schedule, today, off(habit.id)),
      };
    }

    return {
      id: habit.id,
      name: habit.name,
      targetValue: target,
      unit: habit.unit,
      value: todaysValue,
      resting: off(habit.id).has(today) && todaysValue < target,
      progress: target > 0 ? Math.min(1, todaysValue / target) : 0,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      streakUnit: streak.unit,
      weekProgress,
    } satisfies HabitRowData;
  });
}

export async function getInsights(
  userId: string,
  limit = 3,
): Promise<Insight[]> {
  const rows = await db
    .select()
    .from(insightsTable)
    .where(
      and(
        eq(insightsTable.userId, userId),
        sql`${insightsTable.dismissedAt} is null`,
      ),
    )
    .orderBy(desc(insightsTable.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    family: INSIGHT_KIND_TO_FAMILY[row.kind] ?? "mind",
    title: row.title,
    body: row.body ?? "",
  }));
}
