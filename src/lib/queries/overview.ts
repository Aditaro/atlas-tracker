import "server-only";

import { and, asc, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { getGoalSummaries } from "@/lib/queries/goals";
import { notSpending } from "@/lib/queries/not-spending";
import { calendarItems, habitSlips, habits, metricPoints, metricSeries, notes, transactions } from "@/db/schema";
import type { DateString } from "@/lib/dates";
import { summarise, type SummaryTransaction } from "@/lib/finance/summary";
import { BEGINNING, tally, type DoneCounts } from "@/lib/overview";

/** Each function below is independent: the page loads them separately so one failing leaves the rest. */

/** Which days each of these was logged on, from the shared calendar view. */
export async function getActiveDays(userId: string, from: DateString, to: DateString) {
  const rows = await db.select({ source: calendarItems.source, date: calendarItems.date, n: sql<number>`count(*)::int` })
    .from(calendarItems).where(and(eq(calendarItems.userId, userId), inArray(calendarItems.source, ["workout", "study_session", "habit_log", "food_entry"]), gte(calendarItems.date, from), lte(calendarItems.date, to)))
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

export async function getSlips(userId: string, from: DateString, to: DateString) {
  const slips = await db.select({ date: habitSlips.date, trigger: habitSlips.trigger, mood: habitSlips.mood }).from(habitSlips)
    .innerJoin(habits, eq(habits.id, habitSlips.habitId)).where(and(eq(habits.userId, userId), gte(habitSlips.date, from), lte(habitSlips.date, to)));
  const weekday = [0, 0, 0, 0, 0, 0, 0]; // Mon..Sun
  for (const s of slips) weekday[(new Date(`${s.date}T00:00:00Z`).getUTCDay() + 6) % 7]++;
  return { slips: slips.length, byWeekday: weekday, triggers: tally(slips.map((s) => s.trigger)).slice(0, 3), moods: tally(slips.map((s) => s.mood)).slice(0, 3) };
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

/** How much of everything got done, counted from the records themselves. Goals and challenges count when Atlas shows them as done, marked or not. */
export async function getDone(userId: string, from: DateString, to: DateString, timezone: string): Promise<DoneCounts> {
  const day = (at: SQL) => sql`(${at} at time zone ${timezone})::date between ${from}::date and ${to}::date`;
  const between = sql`between ${from}::date and ${to}::date`;
  const counted = db.execute<Omit<DoneCounts, "goals">>(sql`
    select
      (select count(*) from projects where user_id = ${userId} and finished_on ${between})::int as projects,
      (select count(*) from challenge_attempts a join challenges c on c.id = a.challenge_id where c.user_id = ${userId} and a.outcome = 'completed' and a.ended_on ${between})::int as challenges,
      (select count(*) from habit_logs l join habits h on h.id = l.habit_id where h.user_id = ${userId} and h.kind = 'build' and l.date ${between} and l.value >= coalesce(h.target_value, 1))::int as habits,
      (select count(*) from challenge_days d join challenge_attempts a on a.id = d.attempt_id join challenges c on c.id = a.challenge_id where c.user_id = ${userId} and d.status = 'passed' and d.date ${between})::int as "challengeDays",
      (select count(*) from tasks where user_id = ${userId} and completed_at is not null and ${day(sql`completed_at`)})::int as tasks,
      (select count(*) from workouts where user_id = ${userId} and ended_at is not null and date ${between})::int as workouts,
      (select count(distinct (exercise_id, (achieved_at at time zone ${timezone})::date)) from personal_records where user_id = ${userId} and ${day(sql`achieved_at`)})::int as records,
      (select coalesce(sum(focus_seconds_elapsed) / 60, 0) from study_sessions where user_id = ${userId} and ${day(sql`started_at`)})::int as focus,
      (select coalesce(sum(minutes), 0) from meditation_sessions where user_id = ${userId} and date ${between})::int as meditation,
      (select count(*) from hobby_sessions s join hobbies h on h.id = s.hobby_id where h.user_id = ${userId} and s.date ${between})::int as hobbies,
      (select count(*) from practice_problems where user_id = ${userId} and date ${between})::int as problems,
      (select count(*) from (select date from food_entries where user_id = ${userId} union select date from macro_days where user_id = ${userId}) f where date ${between})::int as food,
      ((select count(*) from notes where user_id = ${userId} and not archived and coalesce(date, (created_at at time zone ${timezone})::date) ${between})
        + (select count(*) from goal_notes n join goals g on g.id = n.goal_id where g.user_id = ${userId} and n.date ${between})
        + (select count(*) from project_notes n join projects p on p.id = n.project_id where p.user_id = ${userId} and n.date ${between}))::int as notes,
      -- One finished on a day you never gave only counts towards all time.
      (select count(*) from media_items where user_id = ${userId} and status = 'completed' and coalesce(finished_on, ${BEGINNING}::date) ${between})::int as media,
      (select count(*) from daily_photos where user_id = ${userId} and date ${between})::int as photos,
      (select count(*) from voice_notes where user_id = ${userId} and date ${between})::int as voice,
      (select count(*) from ideas where user_id = ${userId} and ${day(sql`created_at`)})::int as ideas,
      (select count(*) from list_items i join lists l on l.id = i.list_id where l.user_id = ${userId} and ${day(sql`i.created_at`)})::int as kept`);
  // ponytail: a goal marked by hand keeps no date of its own, so a later edit moves it. Add achieved_on if that matters.
  const marked = db.execute<{ id: string; on: DateString }>(sql`select id, (updated_at at time zone ${timezone})::date::text as on from goals where user_id = ${userId} and status = 'achieved'`);
  const [[row], markedRows, goals, challenges] = await Promise.all([counted, marked, getGoalSummaries(userId, to), getChallengeSummaries(userId, to)]);
  const markedOn = new Map(markedRows.map((g) => [g.id, g.on]));
  const inside = (on: DateString | null | undefined) => !!on && on >= from && on <= to;
  return {
    ...row,
    goals: goals.filter((g) => g.status !== "abandoned" && inside(g.reachedOn ?? markedOn.get(g.id))).length,
    challenges: row.challenges + challenges.filter((c) => c.attempt?.outcome === "in_progress" && c.progress?.outcome === "completed" && inside(c.progress.endsOn)).length,
  };
}
