import "server-only";

import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { freeDays, habitLogs, habits, habitSkips, rewardClaims, rewards, users, xpEvents } from "@/db/schema";
import { addDays, type DateString } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { FREE_DAY_REACH, summarise, type Area, type Progress } from "@/lib/progress";
import { getHabits } from "@/lib/queries/habits";
import { isDue, type HabitSchedule } from "@/lib/streaks";
import { xpForAction } from "@/lib/xp";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** How many of each weekday's piece you hold, Sunday first: one for every day with all its habits done. */
export async function getCaptured(userId: string): Promise<number[]> {
  const rows = await db.execute<{ day: number; n: number }>(sql`
    select extract(dow from substring(reason from 13)::date)::int as day, count(*)::int as n from xp_events
    where user_id = ${userId} and source_type = 'achievement' and reason like 'perfect_day:%' group by 1`);
  return Array.from({ length: 7 }, (_, d) => Number(rows.find((r) => Number(r.day) === d)?.n ?? 0));
}

/**
 * Levels, coins and free days. Habits, tasks, workouts and challenge days are in the XP ledger; the rest is
 * counted from the records themselves, so deleting one takes its XP back without anything to keep in step.
 */
export async function getProgress(userId: string, on: Tx | typeof db = db): Promise<Progress> {
  const [row] = await on.execute<{ xp: Partial<Record<Area, number>> | null; spent: number; free: number; perfect: number }>(sql`
    with earned (area, xp) as (
      select case e.source_type when 'workout' then 'body' when 'habit_log' then coalesce(e.area::text, h.area::text, 'life') else 'life' end, e.amount
        from xp_events e left join habit_logs l on e.source_type = 'habit_log' and l.id = e.source_id left join habits h on h.id = l.habit_id where e.user_id = ${userId}
      union all select 'body', 3 from (
        select date from macro_days where user_id = ${userId}
        union select date from food_entries where user_id = ${userId}
      ) food_days
      union all select 'mind', least(30, focus_seconds_elapsed / 300) from study_sessions where user_id = ${userId} and status in ('completed', 'cancelled')
      union all select 'mind', least(20, greatest(2, minutes / 2)) from meditation_sessions where user_id = ${userId}
      union all select 'mind', case when kind = 'journal' then 5 else 3 end from notes where user_id = ${userId}
      union all select 'craft', 10 from practice_problems where user_id = ${userId}
      union all select 'craft', least(30, greatest(5, coalesce(s.minutes, 0) / 5)) from hobby_sessions s join hobbies b on b.id = s.hobby_id where b.user_id = ${userId}
      -- A day with a photo counts once, however many sets and candid ones it has.
      union all select 'life', 3 from (select distinct date from daily_photos where user_id = ${userId}) photo_days
      union all select 'life', 100 from goals where user_id = ${userId} and status = 'achieved'
      union all select 'life', 40 from goal_milestones m join goals g on g.id = m.goal_id where g.user_id = ${userId} and m.done_on is not null
    )
    select (select json_object_agg(area, total) from (select area, sum(xp)::int as total from earned group by area) t) as xp,
      (select coalesce(sum(cost), 0)::int from reward_claims where user_id = ${userId}) as spent,
      (select count(*)::int from free_days where user_id = ${userId}) as free,
      (select count(*)::int from xp_events where user_id = ${userId} and source_type = 'achievement' and reason like 'perfect_day:%') as perfect`);
  return summarise(row.xp ?? {}, { spent: row.spent, freeDays: row.free, perfectDays: row.perfect });
}

/** Hold this person's balance still while something is spent from it. */
export const lockBalance = (tx: Tx, userId: string) => tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");

/** Whether every habit due that day was done. Resting ones aren't due; a day covered by a free day doesn't count. */
export async function settlePerfectDay(tx: Tx, userId: string, date: DateString) {
  const rows = await tx.select({ schedule: habits.scheduleJson, target: habits.targetValue, value: habitLogs.value, rested: habitSkips.id }).from(habits)
    .innerJoin(users, eq(users.id, habits.userId))
    .leftJoin(habitLogs, and(eq(habitLogs.habitId, habits.id), eq(habitLogs.date, date)))
    .leftJoin(habitSkips, and(eq(habitSkips.habitId, habits.id), eq(habitSkips.date, date)))
    .where(and(eq(habits.userId, userId), eq(habits.archived, false), eq(habits.kind, "build"), sql`((${habits.createdAt} at time zone ${users.timezone})::date <= ${date}::date or ${habitLogs.id} is not null)`));
  const [covered] = await tx.select({ id: freeDays.id }).from(freeDays).where(and(eq(freeDays.userId, userId), eq(freeDays.date, date))).limit(1);
  const due = rows.map((r) => ({ ...r, done: (r.value ?? 0) >= (r.target ?? 1), plan: (r.schedule ?? { kind: "daily" }) as HabitSchedule }))
    .filter((r) => isDue(r.plan, date) && (r.done || !r.rested));
  const reason = `perfect_day:${date}`;
  if (!covered && due.length > 0 && due.every((r) => r.done)) {
    await tx.insert(xpEvents).values({ id: newId(), userId, sourceType: "achievement", sourceId: userId, amount: xpForAction("perfect_day"), reason }).onConflictDoNothing();
  } else {
    await tx.delete(xpEvents).where(and(eq(xpEvents.userId, userId), eq(xpEvents.sourceType, "achievement"), eq(xpEvents.reason, reason)));
  }
}

export type MissedDay = { date: DateString; habits: string[] };

/** Recent days a free day could still cover. */
export async function getMissedDays(userId: string, today: DateString): Promise<MissedDay[]> {
  const byDate = new Map<DateString, string[]>();
  for (const h of await getHabits(userId, today, { historyDays: FREE_DAY_REACH + 1 })) {
    if (h.kind === "break" || h.streakUnit === "week") continue;
    for (const d of h.recent) if (d.status === "missed") byDate.set(d.date, [...(byDate.get(d.date) ?? []), h.name]);
  }
  return [...byDate].map(([date, names]) => ({ date, habits: names })).sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Everything the Levels page shows besides the numbers. */
export async function getTreats(userId: string, today: DateString) {
  const [treats, claims, covered] = await Promise.all([
    db.select({ id: rewards.id, name: rewards.name, cost: rewards.cost }).from(rewards).where(eq(rewards.userId, userId)).orderBy(rewards.cost, rewards.name),
    db.select({ id: rewardClaims.id, name: rewardClaims.name, cost: rewardClaims.cost, date: sql<DateString>`(${rewardClaims.createdAt} at time zone ${users.timezone})::date::text` }).from(rewardClaims)
      .innerJoin(users, eq(users.id, rewardClaims.userId)).where(eq(rewardClaims.userId, userId)).orderBy(sql`${rewardClaims.createdAt} desc`).limit(10),
    db.select({ date: freeDays.date }).from(freeDays).where(and(eq(freeDays.userId, userId), gte(freeDays.date, addDays(today, -FREE_DAY_REACH)), lte(freeDays.date, today))).orderBy(sql`${freeDays.date} desc`),
  ]);
  return { treats, claims, covered: covered.map((c) => c.date) };
}
