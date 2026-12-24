import "server-only";

import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { goalCheckins, goalLinks, goalMilestones, goals } from "@/db/schema";
import { endOfMonth, endOfWeek, type DateString } from "@/lib/dates";
import { milestoneStatus, monthCadenceResult, summarizeCheckins, supportsCadence, type CheckinSummary } from "@/lib/goal-cadence";
import { getActivityPoints } from "@/lib/queries/goal-activity";

type GoalLookback = {
  id: string;
  title: string;
  status: "active" | "paused" | "achieved" | "abandoned";
  /** Cadence outcome for the month; null when the goal has no per-period target. */
  cadence: { kind: "weekly" | "monthly"; target: number; met: number; total: number; current: number; inProgress: boolean } | null;
  checkins: { weekStart: DateString; confidence: number; feeling: string | null; blockers: string | null; note: string | null }[];
  checkinSummary: CheckinSummary;
  milestones: { id: string; title: string; dueOn: DateString; doneOn: DateString | null; status: "done" | "overdue" | "upcoming" }[];
};

/** Everything below is derived from existing records; nothing is stored for the look-back. */
export async function getMonthLookback(userId: string, monthStart: DateString, today: DateString): Promise<GoalLookback[]> {
  const monthEnd = endOfMonth(monthStart);
  const goalRows = await db.select().from(goals).where(eq(goals.userId, userId)).orderBy(asc(goals.status), asc(goals.title));
  if (goalRows.length === 0) return [];
  const ids = goalRows.map((g) => g.id);
  const [links, checkinRows, milestoneRows] = await Promise.all([
    db.select().from(goalLinks).where(inArray(goalLinks.goalId, ids)),
    db.select().from(goalCheckins).where(and(inArray(goalCheckins.goalId, ids), gte(goalCheckins.weekStart, monthStart), lte(goalCheckins.weekStart, monthEnd))).orderBy(asc(goalCheckins.weekStart)),
    db.select().from(goalMilestones).where(and(inArray(goalMilestones.goalId, ids), gte(goalMilestones.dueOn, monthStart), lte(goalMilestones.dueOn, monthEnd))).orderBy(asc(goalMilestones.dueOn)),
  ]);
  // A goal can be fed by several habits (extra sources); group them all, as getGoalSummaries does.
  const cadenceLinks = new Map<string, typeof links>();
  for (const l of links) {
    if (supportsCadence(l.sourceType, l.aggregation)) {
      cadenceLinks.set(l.goalId, [...(cadenceLinks.get(l.goalId) ?? []), l]);
    }
  }
  // A week belongs to the month its Monday is in, so the last one can run into the next month.
  const activity = await getActivityPoints(userId, [...cadenceLinks.values()].flat(), { from: monthStart, to: endOfWeek(monthEnd, 1) });

  return goalRows.map((goal) => {
    const goalLinks = cadenceLinks.get(goal.id) ?? [];
    const link = goalLinks[0];
    // A month that ended before the goal started has nothing to score.
    const started = !goal.startsOn || goal.startsOn <= monthEnd;
    const cadence = link && started && goal.cadence && goal.cadenceTarget
      ? {
          kind: goal.cadence, target: goal.cadenceTarget,
          ...monthCadenceResult({
            cadence: goal.cadence, target: goal.cadenceTarget, aggregation: link.aggregation as "count" | "sum",
            points: goalLinks.flatMap((l) => activity.get(`${l.sourceType}:${l.sourceId}`) ?? []),
            monthStart, today,
          }),
        }
      : null;
    const checkins = checkinRows.filter((c) => c.goalId === goal.id).map((c) => ({ weekStart: c.weekStart, confidence: c.confidence, feeling: c.feeling, blockers: c.blockers, note: c.note }));
    return {
      id: goal.id, title: goal.title, status: goal.status, cadence, checkins,
      checkinSummary: summarizeCheckins(checkins),
      milestones: milestoneRows.filter((m) => m.goalId === goal.id).map((m) => ({ id: m.id, title: m.title, dueOn: m.dueOn, doneOn: m.doneOn, status: milestoneStatus(m, today) })),
    };
  });
}
