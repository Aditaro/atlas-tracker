import "server-only";

import { and, asc, eq, gte, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { challenges, goalNotes, goals, habitLogs, habits, hobbies, hobbySessions, metricPoints, metricSeries, reminders, specialDays, tasks } from "@/db/schema";
import { AUTOMATIC, hhmmNow, timeReached, type AutomaticKind, type TargetKind } from "@/lib/reminders";
import { dueDates } from "@/lib/finance/bills";
import { getLoggingStreak } from "@/lib/queries/home";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { getDaysOff } from "@/lib/queries/rest";
import { getRegularMoney } from "@/lib/queries/regular-money";
import { upcoming } from "@/lib/special-days";
import { isScheduled, type HabitSchedule } from "@/lib/streaks";
import { addDays, dayOfWeek, type DateString } from "@/lib/dates";

export type ReminderRow = {
  id: string;
  kind: "daily" | TargetKind | AutomaticKind;
  /** The habit, goal or other thing it is about. */
  targetId: string | null;
  /** 0 = Sunday. Null means every day. */
  weekdays: number[] | null;
  label: string;
  timeOfDay: string;
  enabled: boolean;
};

/** All of the user's reminders with a readable label, for the settings page. */
export async function listReminders(userId: string): Promise<ReminderRow[]> {
  const rows = await db
    .select({ r: reminders, name: sql<string | null>`coalesce(${habits.name}, ${tasks.title}, ${goals.title}, ${challenges.name}, ${hobbies.name}, ${metricSeries.name}, ${reminders.title})` })
    .from(reminders)
    .leftJoin(habits, eq(habits.id, reminders.habitId))
    .leftJoin(tasks, eq(tasks.id, reminders.taskId))
    .leftJoin(goals, eq(goals.id, reminders.goalId))
    .leftJoin(challenges, eq(challenges.id, reminders.challengeId))
    .leftJoin(hobbies, eq(hobbies.id, reminders.hobbyId))
    .leftJoin(metricSeries, eq(metricSeries.id, reminders.seriesId))
    .where(eq(reminders.userId, userId))
    .orderBy(asc(reminders.timeOfDay), asc(reminders.id));
  return rows.map(({ r, name }) => ({
    id: r.id, kind: r.kind, timeOfDay: r.timeOfDay, enabled: r.enabled, weekdays: r.weekdays,
    targetId: r.habitId ?? r.taskId ?? r.goalId ?? r.challengeId ?? r.hobbyId ?? r.seriesId,
    label: name ?? (r.kind in AUTOMATIC ? AUTOMATIC[r.kind as AutomaticKind].label : "Reminder"),
  }));
}

/** The habits and coming tasks a new reminder can be about. */
export async function getReminderTargets(userId: string, today: DateString) {
  const [habitRows, taskRows] = await Promise.all([
    db.select({ id: habits.id, name: habits.name }).from(habits)
      .where(and(eq(habits.userId, userId), eq(habits.archived, false), eq(habits.kind, "build"))).orderBy(asc(habits.sort)),
    db.select({ id: tasks.id, name: tasks.title }).from(tasks)
      .where(and(eq(tasks.userId, userId), gte(tasks.scheduledFor, today), isNull(tasks.completedAt), notInArray(tasks.status, ["done", "cancelled"])))
      .orderBy(asc(tasks.scheduledFor)).limit(100),
  ]);
  return { habits: habitRows, tasks: taskRows };
}

export type PlanItem = {
  id: string;
  /** "HH:MM" on the phone's own clock. */
  time: string;
  text: string;
  /** Where tapping it goes. */
  path: string;
  /** Only on these days; without it, every day (or every one of `weekdays`). */
  dates?: DateString[];
  /** 0 = Sunday. */
  weekdays?: number[];
  /** Already dealt with today. */
  skip?: DateString;
};
/** How far ahead dated ones are worked out, in case Atlas isn't opened for a while. */
const HORIZON = 60;

/**
 * Every reminder as something the phone can keep on its own. Whatever is already done is marked to skip
 * today; the phone fetches this again each time you leave Atlas, so it is always as fresh as your last visit.
 */
export async function reminderPlan(userId: string, today: DateString): Promise<PlanItem[]> {
  const all = await db.select({ r: reminders, habit: habits, task: tasks, goal: goals, hobby: hobbies, series: metricSeries }).from(reminders)
    .leftJoin(habits, eq(habits.id, reminders.habitId)).leftJoin(tasks, eq(tasks.id, reminders.taskId)).leftJoin(goals, eq(goals.id, reminders.goalId))
    .leftJoin(hobbies, eq(hobbies.id, reminders.hobbyId)).leftJoin(metricSeries, eq(metricSeries.id, reminders.seriesId))
    .where(and(eq(reminders.userId, userId), eq(reminders.enabled, true))).orderBy(asc(reminders.timeOfDay), asc(reminders.id));
  const has = (kind: ReminderRow["kind"]) => all.some(({ r }) => r.kind === kind);
  const ids = (field: "goalId" | "hobbyId" | "seriesId") => all.flatMap(({ r }) => r[field] ?? []);
  const [logs, regular, days, streak, running, noted, practised, measured] = await Promise.all([
    has("habit") ? db.select({ id: habitLogs.habitId, value: habitLogs.value, target: habits.targetValue }).from(habitLogs).innerJoin(habits, eq(habits.id, habitLogs.habitId)).where(and(eq(habits.userId, userId), eq(habitLogs.date, today))) : [],
    has("money") ? getRegularMoney(userId, today) : [],
    has("birthday") ? db.select().from(specialDays).where(eq(specialDays.userId, userId)) : [],
    has("streak") ? getLoggingStreak(userId, today) : null,
    has("challenge") ? getChallengeSummaries(userId, today) : [],
    has("goal") ? db.select({ id: goalNotes.goalId }).from(goalNotes).where(and(inArray(goalNotes.goalId, ids("goalId")), eq(goalNotes.date, today))) : [],
    has("hobby") ? db.select({ id: hobbySessions.hobbyId }).from(hobbySessions).where(and(inArray(hobbySessions.hobbyId, ids("hobbyId")), eq(hobbySessions.date, today))) : [],
    has("measure") ? db.select({ id: metricPoints.seriesId }).from(metricPoints).where(and(inArray(metricPoints.seriesId, ids("seriesId")), eq(metricPoints.date, today))) : [],
  ]);
  const done = new Set([...logs.filter((l) => l.value >= (l.target ?? 1)), ...noted, ...practised, ...measured].map((l) => l.id));
  const off = await getDaysOff(userId);
  const until = addDays(today, HORIZON);

  return all.flatMap(({ r, habit, task, goal, hobby, series }): PlanItem[] => {
    const base = { id: r.id, time: r.timeOfDay };
    /** On the days picked for it, unless it is already seen to today. */
    const onDays = (id: string | null, text: string, path: string) => [{ ...base, text, path, ...(r.weekdays ? { weekdays: r.weekdays } : {}), ...(id && done.has(id) ? { skip: today } : {}) }];
    /** One item per day, so two things on one day share a single notification. */
    const dated = (found: { date: DateString; text: string }[], path: string) =>
      [...new Set(found.map((f) => f.date))].sort().map((date) => ({ ...base, id: `${r.id}:${date}`, dates: [date], path, text: found.filter((f) => f.date === date).map((f) => f.text).join(", ") }));
    switch (r.kind) {
      case "daily":
        return onDays(null, r.title ?? "Reminder", "/");
      case "goal":
        return goal?.status === "active" ? onDays(goal.id, goal.title, "/goals") : [];
      case "hobby":
        return hobby && !hobby.archived ? onDays(hobby.id, hobby.name, "/hobbies") : [];
      case "measure":
        return series && !series.archived ? onDays(series.id, `${series.name}: log today's`, `/metrics/${series.id}`) : [];
      case "challenge": {
        const c = running.find((x) => x.id === r.challengeId);
        if (!c?.attempt || c.attempt.outcome !== "in_progress" || c.progress?.outcome === "completed" || c.progress?.mustRestart) return [];
        // It stops by itself on the last day.
        const last = addDays(c.attempt.startedOn, c.durationDays - 1);
        const dates = Array.from({ length: HORIZON }, (_, i) => addDays(today, i)).filter((d) => d >= c.attempt!.startedOn && d <= last && (!r.weekdays || r.weekdays.includes(dayOfWeek(d))));
        return dates.length ? [{ ...base, text: c.name, path: "/challenges", dates, ...(c.todayPassed ? { skip: today } : {}) }] : [];
      }
      case "habit": {
        if (!habit || habit.archived || habit.kind !== "build") return [];
        const schedule = (habit.scheduleJson ?? { kind: "daily" }) as HabitSchedule;
        // Ask the one place that knows a habit's schedule, a week at a time.
        const week = Array.from({ length: 7 }, (_, i) => addDays(today, i)).filter((d) => isScheduled(schedule, d));
        // Resting later on (a holiday, say): the phone keeps the exact days instead, so it stays quiet through it.
        if ([...off(habit.id)].some((d) => d >= today)) {
          const dates = Array.from({ length: HORIZON }, (_, i) => addDays(today, i)).filter((d) => isScheduled(schedule, d) && !off(habit.id).has(d));
          return dates.length ? [{ ...base, text: habit.name, path: "/", dates, ...(done.has(habit.id) ? { skip: today } : {}) }] : [];
        }
        return week.length ? [{ ...base, text: habit.name, path: "/", ...(week.length < 7 ? { weekdays: week.map(dayOfWeek).sort() } : {}), ...(done.has(habit.id) ? { skip: today } : {}) }] : [];
      }
      case "task":
        return task?.scheduledFor && task.scheduledFor >= today && !task.completedAt && task.status !== "done" && task.status !== "cancelled"
          ? [{ ...base, text: task.title, path: `/tasks/${task.id}`, dates: [task.scheduledFor] }] : [];
      case "money":
        return dated(regular.filter((m) => m.active).flatMap((m) => dueDates(m.rule, today, until).filter((date) => !m.done.includes(date)).map((date) => ({ date, text: m.kind === "salary" ? `${m.name}: did it arrive?` : `${m.name} is due` }))), "/finance/bills");
      case "birthday":
        return dated(days.map((d) => { const next = upcoming(d, today); return { date: next.date, text: `${d.name}'s ${d.kind}${next.turns ? ` (${next.turns})` : ""}` }; }).filter((d) => d.date <= until), "/calendar/special");
      case "streak":
        return [{ ...base, text: streak?.current ? `Log one thing to keep your ${streak.current}-day streak` : "Log one thing to start a streak", path: "/", ...(streak?.week.at(-1)?.logged ? { skip: today } : {}) }];
    }
  });
}

/** Is this one meant for `date`? The Android app applies the same rule. */
export function planCovers(item: PlanItem, date: DateString): boolean {
  if (item.skip === date) return false;
  if (item.dates) return item.dates.includes(date);
  return !item.weekdays || item.weekdays.includes(dayOfWeek(date));
}

/** What should be showing right now while Atlas is open: the same plan, up to this minute. */
export async function dueReminders(userId: string, today: DateString, timezone: string): Promise<{ id: string; label: string; timeOfDay: string }[]> {
  const now = hhmmNow(timezone);
  return (await reminderPlan(userId, today)).filter((i) => timeReached(i.time, now) && planCovers(i, today)).map((i) => ({ id: i.id.split(":")[0], label: i.text, timeOfDay: i.time }));
}
