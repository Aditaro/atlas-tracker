import "server-only";

import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { notSpending } from "@/lib/queries/not-spending";
import { calendarItems, habitLogs, habitSlips, habits, meditationSessions, metricPoints, metricSeries, notes, transactions } from "@/db/schema";
import type { DateString } from "@/lib/dates";
import { summarise, type SummaryTransaction } from "@/lib/finance/summary";
import { tally } from "@/lib/overview";

/** Each function below is independent: the page loads them separately so one failing leaves the rest. */

/** Which days each module was active on, from the shared calendar view. */
export async function getActiveDays(userId: string, from: DateString, to: DateString) {
  const rows = await db.select({ source: calendarItems.source, date: calendarItems.date, n: sql<number>`count(*)::int` })
    .from(calendarItems).where(and(eq(calendarItems.userId, userId), gte(calendarItems.date, from), lte(calendarItems.date, to)))
    .groupBy(calendarItems.source, calendarItems.date);
  const bySource = new Map<string, Set<DateString>>();
  for (const r of rows) (bySource.get(r.source) ?? bySource.set(r.source, new Set()).get(r.source)!).add(r.date);
  return bySource;
}

export async function getMood(userId: string, from: DateString, to: DateString) {
  const rows = await db.select({ date: notes.date, mood: notes.mood, energy: notes.energy }).from(notes)
    .where(and(eq(notes.userId, userId), eq(notes.kind, "journal"), eq(notes.archived, false), gte(notes.date, from), lte(notes.date, to)));
  const mood = new Map<DateString, number>();
  const energy = new Map<DateString, number>();
  for (const r of rows) { if (r.date && r.mood) mood.set(r.date, r.mood); if (r.date && r.energy) energy.set(r.date, r.energy); }
  return { mood, energy, entries: rows.length };
}

export async function getMoney(userId: string, from: DateString, to: DateString) {
  const rows = await db.select({ accountId: transactions.accountId, date: transactions.date, amountMinor: transactions.amountMinor, categoryId: transactions.categoryId, transferGroupId: notSpending })
    .from(transactions).where(and(eq(transactions.userId, userId), gte(transactions.date, from), lte(transactions.date, to)));
  return summarise(rows as SummaryTransaction[]);
}

export async function getHabitsAndBreaks(userId: string, from: DateString, to: DateString) {
  const [build, slips] = await Promise.all([
    db.select({ date: habitLogs.date }).from(habitLogs).innerJoin(habits, eq(habits.id, habitLogs.habitId))
      .where(and(eq(habits.userId, userId), eq(habits.kind, "build"), gte(habitLogs.date, from), lte(habitLogs.date, to), sql`${habitLogs.value} >= coalesce(${habits.targetValue}, 1)`)),
    db.select({ date: habitSlips.date, habit: habits.name, trigger: habitSlips.trigger, mood: habitSlips.mood }).from(habitSlips)
      .innerJoin(habits, eq(habits.id, habitSlips.habitId)).where(and(eq(habits.userId, userId), gte(habitSlips.date, from), lte(habitSlips.date, to))),
  ]);
  const weekday = [0, 0, 0, 0, 0, 0, 0]; // Mon..Sun
  for (const s of slips) weekday[(new Date(`${s.date}T00:00:00Z`).getUTCDay() + 6) % 7]++;
  return { buildLogs: build.length, buildDays: new Set(build.map((b) => b.date)).size, slips: slips.length, byWeekday: weekday, triggers: tally(slips.map((s) => s.trigger)).slice(0, 3), moods: tally(slips.map((s) => s.mood)).slice(0, 3) };
}

export async function getMeasures(userId: string, from: DateString, to: DateString) {
  const series = await db.select({ id: metricSeries.id, name: metricSeries.name, unit: metricSeries.unit }).from(metricSeries).where(and(eq(metricSeries.userId, userId), eq(metricSeries.archived, false))).orderBy(asc(metricSeries.sort), asc(metricSeries.name));
  if (!series.length) return [];
  const pts = await db.select({ seriesId: metricPoints.seriesId, date: metricPoints.date, value: metricPoints.value }).from(metricPoints)
    .where(and(inArray(metricPoints.seriesId, series.map((s) => s.id)), gte(metricPoints.date, from), lte(metricPoints.date, to))).orderBy(asc(metricPoints.date));
  return series.flatMap((s) => {
    const mine = pts.filter((p) => p.seriesId === s.id);
    return mine.length ? [{ name: s.name, unit: s.unit, first: mine[0].value, last: mine[mine.length - 1].value, count: mine.length }] : [];
  });
}

export async function getMindTime(userId: string, from: DateString, to: DateString, timezone: string) {
  const [med, study, tasksDone] = await Promise.all([
    db.select({ minutes: sql<number>`coalesce(sum(${meditationSessions.minutes}), 0)::int`, sessions: sql<number>`count(*)::int` }).from(meditationSessions)
      .where(and(eq(meditationSessions.userId, userId), gte(meditationSessions.date, from), lte(meditationSessions.date, to))),
    db.execute<{ minutes: number }>(sql`select coalesce(sum(focus_seconds_elapsed) / 60, 0)::int as minutes from study_sessions where user_id = ${userId} and (started_at at time zone ${timezone})::date between ${from} and ${to}`),
    db.execute<{ n: number }>(sql`select count(*)::int as n from tasks where user_id = ${userId} and completed_at is not null and (completed_at at time zone ${timezone})::date between ${from} and ${to}`),
  ]);
  return { meditationMinutes: med[0].minutes, meditationSessions: med[0].sessions, focusMinutes: [...study][0]?.minutes ?? 0, tasksDone: [...tasksDone][0]?.n ?? 0 };
}
