import "server-only";

import { cache } from "react";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { MODULES } from "@/config/modules";
import { userPreferences } from "@/db/schema";
import { addDays, type DateString } from "@/lib/dates";
import { dayStreak } from "@/lib/day-streak";

/** What this person put on Home, as saved: see src/lib/home-parts.ts. */
export async function getHomeParts(userId: string): Promise<string[]> {
  const [row] = await db.select({ parts: userPreferences.homeParts }).from(userPreferences).where(eq(userPreferences.userId, userId));
  return row?.parts ?? [];
}

/** The two parts most people never start, while they are empty: the menu leaves them to Track until then. */
export async function getUnusedParts(userId: string): Promise<string[]> {
  const [r] = await db.execute<{ hobbies: boolean; projects: boolean }>(sql`select exists(select 1 from hobbies where user_id = ${userId}) as hobbies, exists(select 1 from projects where user_id = ${userId}) as projects`);
  return [...(r.hobbies ? [] : [MODULES.hobbies.href]), ...(r.projects ? [] : [MODULES.projects.href])];
}

export type LoggingStreak = { current: number; best: number; week: { date: DateString; logged: boolean }[] };

/**
 * Days you logged something yourself, across every module. Planned events, scheduled tasks and
 * imported bank rows don't count: the streak is about showing up, not about what was on file.
 */
const logged = (userId: string) => sql`
    with me as (select id, timezone as tz from users where id = ${userId}), days (date, kind) as (
      select l.date, 'habit' from habit_logs l join habits h on h.id = l.habit_id, me where h.user_id = me.id
      union select date, 'workout' from workouts w, me where w.user_id = me.id and ended_at is not null
      union select date, 'money' from transactions t, me where t.user_id = me.id and t.source in ('manual', 'recurring')
      union select date, 'food' from food_entries f, me where f.user_id = me.id
      union select date, 'food' from macro_days d, me where d.user_id = me.id
      union select p.date, case when s.key = 'problems_solved' then 'practice' else 'measure' end from metric_points p join metric_series s on s.id = p.series_id, me where s.user_id = me.id
      union select e.date, 'money' from investment_entries e join investments i on i.id = e.investment_id, me where i.user_id = me.id
      union select d.date, case when l.done or coalesce(l.value, 0) > 0 or l.note <> '' then 'challenge' else 'opened' end from challenge_days d join challenge_rule_logs l on l.challenge_day_id = d.id join challenge_attempts a on a.id = d.attempt_id join challenges c on c.id = a.challenge_id, me where c.user_id = me.id
      union select (created_at at time zone me.tz)::date, 'note' from ideas i, me where i.user_id = me.id
      union select (i.created_at at time zone me.tz)::date, 'note' from list_items i join lists l on l.id = i.list_id, me where l.user_id = me.id
      union select date, 'meditation' from meditation_sessions m, me where m.user_id = me.id
      union select s.date, 'hobby' from hobby_sessions s join hobbies h on h.id = s.hobby_id, me where h.user_id = me.id
      union select n.date, 'note' from goal_notes n join goals g on g.id = n.goal_id, me where g.user_id = me.id
      union select n.date, 'note' from project_notes n join projects p on p.id = n.project_id, me where p.user_id = me.id
      union select date, 'photo' from daily_photos p, me where p.user_id = me.id
      union select date, 'note' from voice_notes v, me where v.user_id = me.id
      union select date, 'practice' from practice_problems p, me where p.user_id = me.id
      union select (completed_at at time zone me.tz)::date, 'task' from tasks t, me where t.user_id = me.id and completed_at is not null
      union select (started_at at time zone me.tz)::date, 'study' from study_sessions s, me where s.user_id = me.id
      union select (created_at at time zone me.tz)::date, 'note' from notes n, me where n.user_id = me.id and not archived
      -- A day you chose to rest, or covered with a free day, carries the run on.
      union select s.date, 'rest' from habit_skips s join habits h on h.id = s.habit_id, me where h.user_id = me.id
      union select date, 'rest' from free_days f, me where f.user_id = me.id
    )`;

/** Every day with something on it. The heaviest query there is, so a page that shows both the streak and the story runs it once. */
const getDays = cache((userId: string) => db.execute<{ date: DateString; others: number; rested: boolean; habit: boolean }>(sql`${logged(userId)}
    select date::text as date, (count(*) filter (where kind not in ('habit', 'rest', 'opened')))::int as others, bool_or(kind = 'rest') as rested, bool_or(kind = 'habit') as habit
    from days group by 1 order by 1`));

export async function getLoggedDays(userId: string, today: DateString): Promise<DateString[]> {
  return (await getDays(userId)).filter((d) => d.date <= today).map((d) => d.date);
}

/** How many different kinds of thing you logged each day besides habits, whether you did a habit, and whether you rested. Notes, ideas and lists are one kind. */
export async function getLoggedKinds(userId: string, from: DateString, today: DateString) {
  return (await getDays(userId)).filter((d) => d.date >= from && d.date <= today);
}

export async function getLoggingStreak(userId: string, today: DateString): Promise<LoggingStreak> {
  const dates = await getLoggedDays(userId, today);
  const set = new Set(dates);
  const { current, best } = dayStreak(dates, today);
  return { current, best, week: Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((date) => ({ date, logged: set.has(date) })) };
}

/** One short line of live state per module. A module with nothing yet is simply absent. */
export async function getModuleGlances(userId: string, today: DateString): Promise<Record<string, string>> {
  const [r] = await db.execute<Record<string, number | string | null>>(sql`
    select
      (select count(*)::int from habits where user_id = ${userId} and not archived and kind = 'build') as habits,
      (select count(*)::int from challenge_attempts a join challenges c on c.id = a.challenge_id where c.user_id = ${userId} and c.status = 'active' and a.outcome = 'in_progress') as challenges,
      (select count(*)::int from tasks where user_id = ${userId} and completed_at is null and status not in ('done', 'cancelled')) as tasks,
      (select count(*)::int from projects where user_id = ${userId} and not archived and finished_on is null) as projects,
      (select count(*)::int from projects where user_id = ${userId}) as all_projects,
      (select max(date)::text from workouts where user_id = ${userId} and ended_at is not null) as fitness,
      (select count(*)::int from food_entries where user_id = ${userId} and date = ${today}::date) as food,
      (select count(*)::int from transactions where user_id = ${userId} and date = ${today}::date) as finance,
      (select count(*)::int from accounts where user_id = ${userId} and not archived) as accounts,
      (select count(*)::int from tasks where user_id = ${userId}) as all_tasks,
      (select count(*)::int from foods where user_id = ${userId}) as foods,
      (select count(*)::int from notes where user_id = ${userId} and not archived) as notes,
      (select coalesce(sum(focus_seconds_elapsed), 0)::int / 60 from study_sessions s join users u on u.id = s.user_id where s.user_id = ${userId} and (s.started_at at time zone u.timezone)::date > ${today}::date - 7) as study,
      (select count(*)::int from metric_series where user_id = ${userId} and not archived) as metrics,
      (select count(*)::int from media_items where user_id = ${userId} and status = 'in_progress') as media,
      (select count(*)::int from media_items where user_id = ${userId}) as all_media,
      (select count(*)::int from hobbies where user_id = ${userId}) as all_hobbies,
      (select count(*)::int from study_sessions where user_id = ${userId}) as all_study,
      (select count(*)::int from events where user_id = ${userId}) as all_events,
      (select count(*)::int from habits where user_id = ${userId}) as all_habits,
      (select count(*)::int from challenges where user_id = ${userId}) as all_challenges,
      (select count(*)::int from ideas where user_id = ${userId}) as ideas,
      (select coalesce(sum(s.minutes), 0)::int from hobby_sessions s join hobbies h on h.id = s.hobby_id where h.user_id = ${userId} and s.date > ${today}::date - 7) as hobbies,
      (select max(date)::text from meditation_sessions where user_id = ${userId}) as meditation,
      (select count(*)::int from daily_photos where user_id = ${userId}) as photos,
      (select count(*)::int from voice_notes where user_id = ${userId}) as voice,
      (select count(*)::int from practice_problems where user_id = ${userId}) as practice,
      (select count(*)::int from events e join users u on u.id = e.user_id where e.user_id = ${userId} and (e.starts_at at time zone u.timezone)::date between ${today}::date and ${today}::date + 7) as events`);
  const n = (key: string) => Number(r[key] ?? 0);
  const ago = (key: string) => {
    const date = r[key] as DateString | null;
    if (!date) return "";
    return date === today ? "Today" : date === addDays(today, -1) ? "Yesterday" : `${Math.round((Date.parse(today) - Date.parse(date)) / 864e5)} days ago`;
  };
  const many = (key: string, one: string, more = `${one}s`) => (n(key) ? `${n(key)} ${n(key) === 1 ? one : more}` : "");
  const all: Record<string, string> = {
    habits: n("habits") ? `${n("habits")} active` : n("all_habits") ? "None active" : "", challenges: n("challenges") ? `${n("challenges")} running` : n("all_challenges") ? "None running" : "", tasks: n("tasks") ? `${n("tasks")} open` : n("all_tasks") ? "All done" : "", fitness: ago("fitness"),
    projects: n("projects") ? `${n("projects")} going` : n("all_projects") ? "All finished" : "",
    food: n("food") ? `${n("food")} today` : n("foods") ? "Nothing today" : "", finance: n("finance") ? `${n("finance")} today` : n("accounts") ? "Nothing today" : "", notes: many("notes", "note"),
    study: n("study") ? `${n("study")} min this week` : n("all_study") ? "None this week" : "", metrics: many("metrics", "measure"), media: n("media") ? `${n("media")} on the go` : n("all_media") ? "None on the go" : "",
    ideas: many("ideas", "idea"), hobbies: n("hobbies") ? `${n("hobbies")} min this week` : n("all_hobbies") ? "No minutes this week" : "", meditation: ago("meditation"),
    photos: many("photos", "photo"), voice: many("voice", "recording"), practice: n("practice") ? `${n("practice")} solved` : "", events: n("events") ? `${n("events")} this week` : n("all_events") ? "None this week" : "",
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v));
}
