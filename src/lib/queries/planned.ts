import "server-only";

import { and, between, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { goals, habitLogs, habits, planOverrides, projects, routineSchedule, routines, specialDays, tasks, users, workouts } from "@/db/schema";
import type { FamilyKey } from "@/config/modules";
import { gridRange } from "@/lib/calendar/month";
import { dayOfWeek, eachDay, type DateString } from "@/lib/dates";
import { dueDates, REGULAR } from "@/lib/finance/bills";
import { amountDone, describeSchedule } from "@/lib/habits-shared";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { getRegularMoney } from "@/lib/queries/regular-money";
import { getDaysOff } from "@/lib/queries/rest";
import { listReminders } from "@/lib/queries/reminders";
import { nextOccurrence } from "@/lib/special-days";
import { isScheduled, type HabitSchedule } from "@/lib/streaks";

export type PlannedItem = {
  /** `source:id`, so the calendar can leave out the log that this already shows as done. */
  key: string;
  date: DateString;
  /** A birthday belongs with the day's events; everything else is something to do. */
  part: "event" | "plan";
  family: FamilyKey;
  title: string;
  detail: string;
  time: string | null;
  href: string;
  /** `open` covers today and later; `missed` is only ever a day that has gone. */
  state: "done" | "open" | "missed";
};

/** The day you mean to do it, or failing that its deadline: the same rule as the calendar itself. */
const taskDay = sql<DateString>`coalesce(${tasks.scheduledFor}, (${tasks.dueAt} at time zone ${users.timezone})::date)::text`;

/** Everything with a day of its own in this month's grid, whichever module it lives in. Worked out, never stored. */
export async function getPlannedMonth(userId: string, month: DateString, today: DateString): Promise<PlannedItem[]> {
  const { from, to } = gridRange(month), days = eachDay(from, to);
  const [habitRows, logs, challenges, taskRows, week, moved, trained, regular, goalRows, projectRows, nudges, special] = await Promise.all([
    db.select({ id: habits.id, name: habits.name, unit: habits.unit, schedule: habits.scheduleJson, target: habits.targetValue, since: sql<DateString>`(${habits.createdAt} at time zone ${users.timezone})::date::text` })
      .from(habits).innerJoin(users, eq(users.id, habits.userId)).where(and(eq(habits.userId, userId), eq(habits.archived, false), eq(habits.kind, "build"))).orderBy(habits.sort),
    db.select({ habitId: habitLogs.habitId, date: habitLogs.date, value: habitLogs.value }).from(habitLogs).innerJoin(habits, eq(habits.id, habitLogs.habitId))
      .where(and(eq(habits.userId, userId), between(habitLogs.date, from, to))),
    getChallengeSummaries(userId, today),
    db.select({ id: tasks.id, title: tasks.title, date: taskDay, status: tasks.status, completedAt: tasks.completedAt }).from(tasks)
      .innerJoin(users, eq(users.id, tasks.userId)).where(and(eq(tasks.userId, userId), between(taskDay, from, to), ne(tasks.status, "cancelled"))),
    db.select({ weekday: routineSchedule.weekday, id: routines.id, name: routines.name, since: sql<DateString>`(${routineSchedule.createdAt} at time zone ${users.timezone})::date::text` }).from(routineSchedule)
      .innerJoin(routines, eq(routines.id, routineSchedule.routineId)).innerJoin(users, eq(users.id, routineSchedule.userId)).where(eq(routineSchedule.userId, userId)),
    db.select({ date: planOverrides.date, id: routines.id, name: routines.name }).from(planOverrides).leftJoin(routines, eq(routines.id, planOverrides.routineId))
      .where(and(eq(planOverrides.userId, userId), between(planOverrides.date, from, to))),
    db.select({ date: workouts.date }).from(workouts).where(and(eq(workouts.userId, userId), between(workouts.date, from, to), isNotNull(workouts.endedAt))),
    getRegularMoney(userId, today),
    db.select({ id: goals.id, title: goals.title, date: goals.dueOn }).from(goals).where(and(eq(goals.userId, userId), eq(goals.status, "active"), between(goals.dueOn, from, to))),
    db.select({ id: projects.id, name: projects.name, date: projects.dueOn, finishedOn: projects.finishedOn }).from(projects).where(and(eq(projects.userId, userId), eq(projects.archived, false), between(projects.dueOn, from, to))),
    listReminders(userId),
    db.select().from(specialDays).where(eq(specialDays.userId, userId)),
  ]);

  const off = await getDaysOff(userId);
  const state = (date: DateString, done: boolean): PlannedItem["state"] => (done ? "done" : date < today ? "missed" : "open");
  const logged = new Map(logs.map((l) => [`${l.habitId}:${l.date}`, l.value ?? 1]));
  const overrides = new Map(moved.map((m) => [m.date, m])), workoutDays = new Set(trained.map((w) => w.date));
  const out: PlannedItem[] = [];
  const add = (item: Omit<PlannedItem, "part" | "time"> & Partial<Pick<PlannedItem, "part" | "time">>) => out.push({ part: "plan", time: null, ...item });

  for (const s of special) {
    const date = nextOccurrence(s.month, s.day, from);
    if (date <= to) add({ key: `special:${s.id}`, date, part: "event", family: "life", title: s.name, detail: s.kind === "birthday" ? "Birthday" : "Anniversary", href: "/calendar/special", state: "open" });
  }
  for (const n of nudges) if (n.kind === "daily" && n.enabled) {
    for (const date of days) if (date >= today && (!n.weekdays || n.weekdays.includes(dayOfWeek(date)))) add({ key: `reminder:${n.id}`, date, family: "life", title: n.label, detail: "Reminder", time: n.timeOfDay, href: "/settings/reminders", state: "open" });
  }
  for (const h of habitRows) {
    const schedule = (h.schedule ?? { kind: "daily" }) as HabitSchedule;
    for (const date of days) {
      const value = logged.get(`${h.id}:${date}`) ?? 0, target = h.target ?? 1, done = value >= target;
      // "3 times a week" has no particular day, so a day without it wasn't missed.
      const due = date >= h.since && isScheduled(schedule, date) && (date >= today || schedule.kind !== "times_per_week") && !off(h.id).has(date);
      if (done || due) add({ key: `habit:${h.id}`, date, family: "habits", title: h.name, detail: value > 0 && target > 1 ? `Habit · ${amountDone(value, target, h.unit)}` : `Habit · ${describeSchedule(schedule)}`, href: `/habits/${h.id}`, state: state(date, done) });
    }
  }
  for (const c of challenges) {
    if (c.attempt?.outcome === "abandoned") continue;
    for (const d of c.progress?.days ?? []) if (d.date >= from && d.date <= to && d.status !== "void") {
      add({ key: `challenge:${c.id}`, date: d.date, family: "habits", title: c.name, detail: `Challenge · day ${d.dayIndex} of ${c.durationDays}`, href: "/challenges", state: state(d.date, d.status === "passed") });
    }
  }
  for (const t of taskRows) add({ key: `task:${t.id}`, date: t.date, family: "tasks", title: t.title, detail: "Task", href: `/tasks/${t.id}`, state: state(t.date, Boolean(t.completedAt) || t.status === "done") });
  for (const date of days) {
    const changed = overrides.get(date), usual = week.find((w) => w.weekday === dayOfWeek(date) && date >= w.since);
    const routine = changed ? (changed.id ? changed : null) : usual; // a change with no routine is a rest day
    if (routine) add({ key: `routine:${routine.id}`, date, family: "body", title: routine.name!, detail: "Planned workout", href: "/fitness/plan", state: state(date, workoutDays.has(date)) });
  }
  for (const m of regular) if (m.active) {
    for (const date of dueDates(m.rule, from, to)) {
      const done = m.done.includes(date);
      // An older one counts as missed only while Money still asks about it.
      if (done || date >= today || date === m.dueOn) add({ key: `regular:${m.id}`, date, family: "money", title: m.name, detail: done ? REGULAR[m.kind].past : m.kind === "salary" ? "Salary due" : `${REGULAR[m.kind].label} due`, href: "/finance/bills", state: state(date, done) });
    }
  }
  for (const g of goalRows) add({ key: `goal:${g.id}`, date: g.date!, family: "life", title: g.title, detail: "Goal deadline", href: "/goals", state: g.date! < today ? "missed" : "open" });
  for (const p of projectRows) add({ key: `project:${p.id}`, date: p.date!, family: "tasks", title: p.name, detail: "Project deadline", href: `/projects/${p.id}`, state: state(p.date!, Boolean(p.finishedOn)) });
  return out;
}
