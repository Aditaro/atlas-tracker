import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { DateString } from "@/lib/dates";
import { countMoment, habitMoment, streakMoment, type Moment } from "@/lib/moments";
import { PERFECT_PER_FREE_DAY, titleSince } from "@/lib/progress";
import { getGoalSummaries } from "@/lib/queries/goals";
import { getHabits } from "@/lib/queries/habits";
import { getLoggingStreak } from "@/lib/queries/home";
import { getProgress } from "@/lib/queries/progress";
import { getPlace, sceneAt } from "@/lib/queries/story";
import { goalReached } from "@/lib/projects";
import { arcOf } from "@/lib/story/rules";

type Named = { id: string; name: string; days?: number }[];

/**
 * Everything worth a full screen that you hold right now, the rarest first. Worked out, never stored.
 * It fails as a whole: a list with a part missing would look like things lost, and play them again later.
 */
export async function getMoments(userId: string, today: DateString): Promise<Moment[]> {
  const [streak, habits, progress, { at }, goals, [has]] = await Promise.all([
    getLoggingStreak(userId, today), getHabits(userId, today, { historyDays: 1 }), getProgress(userId), getPlace(userId), getGoalSummaries(userId, today, { brief: true }),
    db.execute<{ challenges: Named; projects: Named; workouts: number; problems: number }>(sql`select
      (select coalesce(json_agg(json_build_object('id', a.id, 'name', c.name, 'days', c.duration_days) order by a.ended_on desc), '[]') from challenge_attempts a join challenges c on c.id = a.challenge_id where c.user_id = ${userId} and a.outcome = 'completed') as challenges,
      (select coalesce(json_agg(json_build_object('id', id, 'name', name) order by finished_on desc), '[]') from projects where user_id = ${userId} and finished_on is not null) as projects,
      (select count(*)::int from workouts where user_id = ${userId} and ended_at is not null) as workouts,
      (select count(*)::int from practice_problems where user_id = ${userId}) as problems`),
  ]);
  const one = { n: 1, tier: 1 }, out: (Moment | null)[] = [];
  if (at) {
    const { arc, chapter } = sceneAt(at.id, at.step);
    if (arc && at.won) out.push({ key: `boss:${at.id}:${at.step}`, scene: "boss", ...one, big: `Boss ${arcOf(at.step) + 1}`, title: `${arc.boss.name}, beaten`, line: arc.boss.says.beaten, story: { id: at.id, foe: arc.boss.id } });
    if (arc && chapter) out.push({ key: `chapter:${at.id}:${at.step}`, scene: "chapter", ...one, big: `Chapter ${at.step}`, title: chapter.title, line: arc.name, story: { id: at.id, foe: null } });
  }
  for (const c of has.challenges) out.push({ key: `challenge:${c.id}`, scene: "board", ...one, n: c.days ?? 1, big: `${c.days}`, title: `days of ${c.name}`, line: "Every square on the board is yours." });
  // Reached by hand, or because its number got there.
  for (const g of goals.filter(goalReached)) out.push({ key: `goal:${g.id}`, scene: "target", ...one, big: "100%", title: g.title, line: "Goal reached. Drawn, held, let go." });
  const since = titleSince(progress.level);
  if (since > 1) out.push({ key: `title:${since}`, scene: "promotion", ...one, n: since, big: `Level ${since}`, title: progress.title, line: "You have grown stronger. The next gate is open." });
  out.push(streakMoment(streak.current), ...habits.map(habitMoment).sort((a, b) => (b?.n ?? 0) - (a?.n ?? 0)));
  const weeks = Math.floor(progress.perfectDays / PERFECT_PER_FREE_DAY);
  if (weeks) out.push({ key: `perfect:${weeks}`, scene: "dominoes", ...one, big: `${weeks * PERFECT_PER_FREE_DAY}`, title: "perfect days", line: "Seven more pieces down, and a free day earned." });
  has.projects.forEach((p, i) => out.push({ key: `project:${p.id}`, scene: "castle", ...one, big: `${has.projects.length - i}`, title: `project${has.projects.length - i === 1 ? "" : "s"} finished: ${p.name}`, line: "Stone by stone, and then the roof." }));
  out.push(countMoment("workouts", has.workouts), countMoment("problems", has.problems));
  return out.filter((m) => m !== null);
}
