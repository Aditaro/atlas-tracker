import "server-only";

import { and, asc, desc, eq, inArray, lte, ne } from "drizzle-orm";
import { decimalsForCurrency } from "@/lib/money";
import { db } from "@/db";
import { accounts, goalCheckins, goalLinks, goalMilestones, goalNotes, goals, habits, hobbies, metricPoints, metricSeries, projects, routines, transactions } from "@/db/schema";
import { computeGoalProgressFromPoints, reachedOn, type GoalProgress, type SourcePoint } from "@/lib/goals";
import { aggregationsForGoalSource, type GoalAggregationInput, type GoalSourceOption, type GoalSourceType } from "@/lib/goals-shared";
import { cadenceProgress, checkinWeekStart, milestoneStatus, supportsCadence, type CadenceProgress } from "@/lib/goal-cadence";
import type { DateString } from "@/lib/dates";
import { getActivityPoints } from "@/lib/queries/goal-activity";

export type GoalSummary = {
  id: string;
  title: string;
  description: string | null;
  targetValue: number;
  unit: string | null;
  startsOn: string | null;
  dueOn: string | null;
  status: "active" | "paused" | "achieved" | "abandoned";
  projectId: string | null;
  source: { type: GoalSourceType; label: string; aggregation: GoalAggregationInput } | null;
  /** Per-source share when a goal combines several habits; empty for a single source. */
  breakdown: { label: string; value: number }[];
  progress: GoalProgress | null;
  /** The day its number got there, however it is marked. */
  reachedOn: DateString | null;
  /** "N per week/month" target and this period's derived value, when set. */
  cadence: { kind: "weekly" | "monthly"; progress: CadenceProgress } | null;
  /** Monday of the current week: the key a check-in saved now is stored under. */
  weekStart: DateString;
  /** This week's check-in, if written, and the most recent earlier one. */
  checkin: { confidence: number; feeling: string | null; blockers: string | null; note: string | null } | null;
  lastCheckin: { weekStart: DateString; confidence: number } | null;
  /** No number to reach: the notes are the whole record. */
  byNotes: boolean;
  /** Newest first. */
  notes: { id: string; date: DateString; body: string }[];
  milestones: { id: string; title: string; dueOn: DateString; doneOn: DateString | null; status: "done" | "overdue" | "upcoming" }[];
};

const ALL_TASKS = "All finished tasks";
const ALL_WORKOUTS = "All finished workouts";

/** Sources shown in the goal builder. All are owned by this user. */
export async function getGoalSources(userId: string): Promise<GoalSourceOption[]> {
  const [habitRows, metricRows, accountRows, projectRows, routineRows, hobbyRows] = await Promise.all([
    db.select({ id: habits.id, name: habits.name, unit: habits.unit }).from(habits).where(and(eq(habits.userId, userId), eq(habits.archived, false), eq(habits.kind, "build"))).orderBy(asc(habits.sort)),
    db.select({ id: metricSeries.id, name: metricSeries.name, unit: metricSeries.unit, direction: metricSeries.direction }).from(metricSeries).where(and(eq(metricSeries.userId, userId), eq(metricSeries.archived, false))).orderBy(asc(metricSeries.sort)),
    db.select({ id: accounts.id, name: accounts.name, currency: accounts.currency }).from(accounts).where(and(eq(accounts.userId, userId), eq(accounts.archived, false))).orderBy(asc(accounts.sort)),
    db.select({ id: projects.id, name: projects.name }).from(projects).where(and(eq(projects.userId, userId), eq(projects.archived, false))).orderBy(asc(projects.name)),
    db.select({ id: routines.id, name: routines.name }).from(routines).where(and(eq(routines.userId, userId), eq(routines.archived, false))).orderBy(asc(routines.name)),
    db.select({ id: hobbies.id, name: hobbies.name }).from(hobbies).where(and(eq(hobbies.userId, userId), eq(hobbies.archived, false))).orderBy(asc(hobbies.name)),
  ]);
  const counted = (type: "task" | "workout", unit: string) => (row: { id: string; name: string }) => ({ id: row.id, type, label: row.name, unit, direction: "increase" as const, aggregations: aggregationsForGoalSource(type) });
  return [
    ...habitRows.map((row) => ({ id: row.id, type: "habit" as const, label: row.name, unit: row.unit, direction: "increase" as const, aggregations: aggregationsForGoalSource("habit") })),
    ...metricRows.map((row) => ({ id: row.id, type: "metric_series" as const, label: row.name, unit: row.unit, direction: row.direction === "down" ? "decrease" as const : "increase" as const, aggregations: aggregationsForGoalSource("metric_series") })),
    ...accountRows.map((row) => ({ id: row.id, type: "account" as const, label: row.name, unit: row.currency, direction: "increase" as const, aggregations: aggregationsForGoalSource("account") })),
    ...[{ id: userId, name: ALL_TASKS }, ...projectRows].map(counted("task", "tasks")),
    ...[{ id: userId, name: ALL_WORKOUTS }, ...routineRows].map(counted("workout", "workouts")),
    ...hobbyRows.map((row) => ({ id: row.id, type: "hobby" as const, label: row.name, unit: "hours", direction: "increase" as const, aggregations: aggregationsForGoalSource("hobby") })),
  ];
}

/**
 * Goal progress reads existing domain records. Nothing in this query is a
 * progress cache: stale derived values are worse than a slightly heavier read.
 * `brief` is for where each one stands and no more: no notes, check-ins, checkpoints or day it was reached, and none you stopped.
 */
export async function getGoalSummaries(userId: string, today: DateString, { brief = false } = {}): Promise<GoalSummary[]> {
  const goalRows = await db.select().from(goals).where(and(eq(goals.userId, userId), brief ? ne(goals.status, "abandoned") : undefined)).orderBy(asc(goals.status), desc(goals.createdAt));
  if (goalRows.length === 0) return [];
  const links = await db.select().from(goalLinks).where(inArray(goalLinks.goalId, goalRows.map((goal) => goal.id)));
  type StoredGoalLink = (typeof links)[number];
  function isSupportedGoalLink(link: StoredGoalLink): link is StoredGoalLink & { sourceType: GoalSourceType; aggregation: GoalAggregationInput } {
    return (
    (link.sourceType === "habit" && ["count", "sum", "streak"].includes(link.aggregation)) ||
    (link.sourceType === "metric_series" && link.aggregation === "latest") ||
    (link.sourceType === "account" && link.aggregation === "balance") ||
    (link.sourceType === "hobby" && (link.aggregation === "sum" || link.aggregation === "count")) ||
    ((link.sourceType === "task" || link.sourceType === "workout") && link.aggregation === "count")
    );
  }
  const goalIds = goalRows.map((goal) => goal.id);
  const [checkinRows, milestoneRows, noteRows] = brief ? [[], [], []] : await Promise.all([
    db.select().from(goalCheckins).where(inArray(goalCheckins.goalId, goalIds)).orderBy(desc(goalCheckins.weekStart)),
    db.select().from(goalMilestones).where(inArray(goalMilestones.goalId, goalIds)).orderBy(asc(goalMilestones.dueOn)),
    db.select().from(goalNotes).where(inArray(goalNotes.goalId, goalIds)).orderBy(desc(goalNotes.date), desc(goalNotes.createdAt)),
  ]);
  const weekStart = checkinWeekStart(today);
  const supported = links.filter(isSupportedGoalLink);
  // Historical unsupported rows are kept intact but shown as unavailable rather
  // than guessed at. A goal may have several links only when they are all counted
  // or summed habits (the API enforces it); their points are added together.
  const linksByGoal = new Map<string, typeof supported>();
  for (const link of supported) linksByGoal.set(link.goalId, [...(linksByGoal.get(link.goalId) ?? []), link]);
  const idsFor = (type: GoalSourceType) => supported.filter((link) => link.sourceType === type).map((link) => link.sourceId);
  const [projectRows, routineRows, hobbyRows, pointGroups, habitRows, seriesRows, pointRows, accountRows, transactionRows] = await Promise.all([
    idsFor("task").length ? db.select({ id: projects.id, name: projects.name }).from(projects).where(and(eq(projects.userId, userId), inArray(projects.id, idsFor("task")))) : Promise.resolve([]),
    idsFor("workout").length ? db.select({ id: routines.id, name: routines.name }).from(routines).where(and(eq(routines.userId, userId), inArray(routines.id, idsFor("workout")))) : Promise.resolve([]),
    idsFor("hobby").length ? db.select({ id: hobbies.id, name: hobbies.name }).from(hobbies).where(and(eq(hobbies.userId, userId), inArray(hobbies.id, idsFor("hobby")))) : Promise.resolve([]),
    getActivityPoints(userId, supported),
    idsFor("habit").length ? db.select({ id: habits.id, name: habits.name, unit: habits.unit }).from(habits).where(and(eq(habits.userId, userId), inArray(habits.id, idsFor("habit")))) : Promise.resolve([]),
    idsFor("metric_series").length ? db.select({ id: metricSeries.id, name: metricSeries.name, unit: metricSeries.unit }).from(metricSeries).where(and(eq(metricSeries.userId, userId), inArray(metricSeries.id, idsFor("metric_series")))) : Promise.resolve([]),
    idsFor("metric_series").length ? db.select({ seriesId: metricPoints.seriesId, date: metricPoints.date, value: metricPoints.value }).from(metricPoints).where(and(inArray(metricPoints.seriesId, idsFor("metric_series")), lte(metricPoints.date, today))) : Promise.resolve([]),
    idsFor("account").length ? db.select({ id: accounts.id, name: accounts.name, currency: accounts.currency, openingBalanceMinor: accounts.openingBalanceMinor }).from(accounts).where(and(eq(accounts.userId, userId), inArray(accounts.id, idsFor("account")))) : Promise.resolve([]),
    idsFor("account").length ? db.select({ accountId: transactions.accountId, date: transactions.date, amountMinor: transactions.amountMinor }).from(transactions).where(and(eq(transactions.userId, userId), inArray(transactions.accountId, idsFor("account")), lte(transactions.date, today))) : Promise.resolve([]),
  ]);
  const labelBySource = new Map<string, { label: string; unit: string | null }>();
  for (const row of habitRows) labelBySource.set(`habit:${row.id}`, { label: row.name, unit: row.unit });
  for (const row of seriesRows) labelBySource.set(`metric_series:${row.id}`, { label: row.name, unit: row.unit });
  for (const row of accountRows) labelBySource.set(`account:${row.id}`, { label: row.name, unit: row.currency });
  labelBySource.set(`task:${userId}`, { label: ALL_TASKS, unit: "tasks" });
  labelBySource.set(`workout:${userId}`, { label: ALL_WORKOUTS, unit: "workouts" });
  for (const row of projectRows) labelBySource.set(`task:${row.id}`, { label: row.name, unit: "tasks" });
  for (const row of hobbyRows) labelBySource.set(`hobby:${row.id}`, { label: row.name, unit: "hours" });
  for (const row of routineRows) labelBySource.set(`workout:${row.id}`, { label: row.name, unit: "workouts" });
  const addPoint = (key: string, point: SourcePoint) => { const group = pointGroups.get(key); if (group) group.push(point); else pointGroups.set(key, [point]); };
  for (const row of pointRows) addPoint(`metric_series:${row.seriesId}`, { date: row.date, value: row.value });
  const unitOf = new Map(accountRows.map((row) => [row.id, 10 ** decimalsForCurrency(row.currency)]));
  for (const row of transactionRows) addPoint(`account:${row.accountId}`, { date: row.date, value: row.amountMinor / (unitOf.get(row.accountId) ?? 100) });
  const openingByAccount = new Map(accountRows.map((row) => [row.id, row.openingBalanceMinor / unitOf.get(row.id)!]));

  return goalRows.map((goal) => {
    const goalLinkList = linksByGoal.get(goal.id) ?? [];
    const link = goalLinkList[0];
    const goalCheckinRows = checkinRows.filter((row) => row.goalId === goal.id);
    const earlier = goalCheckinRows.find((row) => row.weekStart < weekStart);
    const thisWeek = goalCheckinRows.find((row) => row.weekStart === weekStart);
    const base = {
      id: goal.id, title: goal.title, description: goal.description,
      targetValue: goal.targetValue ?? 0, unit: goal.unit,
      startsOn: goal.startsOn, dueOn: goal.dueOn, status: goal.status, projectId: goal.projectId,
      weekStart,
      byNotes: goal.targetValue === null && !links.some((l) => l.goalId === goal.id),
      notes: noteRows.filter((row) => row.goalId === goal.id).map((row) => ({ id: row.id, date: row.date, body: row.body })),
      checkin: thisWeek ? { confidence: thisWeek.confidence, feeling: thisWeek.feeling, blockers: thisWeek.blockers, note: thisWeek.note } : null,
      lastCheckin: earlier ? { weekStart: earlier.weekStart, confidence: earlier.confidence } : null,
      milestones: milestoneRows.filter((row) => row.goalId === goal.id).map((row) => ({
        id: row.id, title: row.title, dueOn: row.dueOn, doneOn: row.doneOn,
        status: milestoneStatus({ dueOn: row.dueOn, doneOn: row.doneOn }, today),
      })),
      cadence: null,
      reachedOn: null,
      breakdown: [] as { label: string; value: number }[],
    };
    if (!link) return { ...base, source: null, progress: null } satisfies GoalSummary;
    const keys = goalLinkList.map((l) => `${l.sourceType}:${l.sourceId}`);
    const key = keys[0];
    const source = labelBySource.get(key);
    if (!source || keys.some((k) => !labelBySource.has(k))) return { ...base, source: null, progress: null } satisfies GoalSummary;
    const allPoints = keys.flatMap((k) => pointGroups.get(k) ?? []);
    const cadence = goal.cadence && goal.cadenceTarget && supportsCadence(link.sourceType, link.aggregation)
      ? { kind: goal.cadence, progress: cadenceProgress({ cadence: goal.cadence, target: goal.cadenceTarget, aggregation: link.aggregation as "count" | "sum", points: allPoints, today }) }
      : null;
    const points = allPoints;
    const inWindow = (list: SourcePoint[]) => (goal.startsOn ? list.filter((point) => point.date >= goal.startsOn!) : list);
    const breakdown = keys.length > 1
      ? keys.map((k) => { const mine = inWindow(pointGroups.get(k) ?? []); return { label: labelBySource.get(k)!.label, value: link.aggregation === "count" ? mine.filter((point) => point.done !== false).length : mine.reduce((sum, point) => sum + (typeof point.value === "number" ? point.value : 1), 0) }; })
      : [];
    // Counts and sums describe activity during the goal's own window. Latest
    // values and balances need their prior history to describe today's state.
    const relevant = (link.aggregation === "count" || link.aggregation === "sum" || link.aggregation === "streak") && goal.startsOn
      ? points.filter((point) => point.date >= goal.startsOn!)
      : points;
    const measured = [
      { targetValue: goal.targetValue ?? 0, direction: goal.direction, startsOn: goal.startsOn ?? undefined, dueOn: goal.dueOn ?? undefined, status: goal.status }, link.aggregation, relevant,
      { today, openingValue: link.sourceType === "account" ? openingByAccount.get(link.sourceId) : undefined },
    ] as const;
    return {
      ...base, cadence, unit: goal.unit ?? (link.sourceType === "hobby" ? (link.aggregation === "count" ? "sessions" : "hours") : source.unit), breakdown,
      source: { type: link.sourceType, label: keys.length > 1 ? keys.map((k) => labelBySource.get(k)!.label).join(" + ") : source.label, aggregation: link.aggregation },
      progress: computeGoalProgressFromPoints(...measured),
      reachedOn: brief ? null : reachedOn(...measured),
    } satisfies GoalSummary;
  });
}
