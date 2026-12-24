import "server-only";

import { and, asc, desc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { accounts, decisionLinks, decisionReviews, decisions, habits, metricSeries, notes, tasks, workouts } from "@/db/schema";
import type { DecisionLinkRole, DecisionLinkSourceOption, DecisionLinkSourceType } from "@/lib/decisions-shared";

export type DecisionReviewSummary = {
  id: string;
  reviewedOn: string;
  outcome: "helpful" | "mixed" | "not_helpful" | "too_early";
  whatHappened: string;
  nextChange: string | null;
};

export type DecisionSummary = {
  id: string;
  question: string;
  choice: string;
  decidedOn: string;
  reviewDueOn: string | null;
  status: "active" | "reviewed" | "archived";
  latestReview: DecisionReviewSummary | null;
};

export type DecisionDetail = DecisionSummary & {
  context: string | null;
  rationale: string | null;
  assumptions: string | null;
  expectedOutcome: string | null;
  links: DecisionLink[];
  reviews: DecisionReviewSummary[];
};

export type DecisionLink = {
  id: string;
  sourceType: DecisionLinkSourceType;
  sourceId: string;
  role: DecisionLinkRole;
  label: string | null;
};

/** Sources shown in the decision form, all scoped to the signed-in user. */
export async function getDecisionLinkSources(userId: string): Promise<DecisionLinkSourceOption[]> {
  const [habitRows, metricRows, accountRows, taskRows, noteRows, workoutRows] = await Promise.all([
    db.select({ id: habits.id, label: habits.name }).from(habits).where(eq(habits.userId, userId)).orderBy(asc(habits.sort)),
    db.select({ id: metricSeries.id, label: metricSeries.name }).from(metricSeries).where(eq(metricSeries.userId, userId)).orderBy(asc(metricSeries.sort)),
    db.select({ id: accounts.id, label: accounts.name }).from(accounts).where(eq(accounts.userId, userId)).orderBy(asc(accounts.sort)),
    db.select({ id: tasks.id, label: tasks.title }).from(tasks).where(eq(tasks.userId, userId)).orderBy(desc(tasks.updatedAt)),
    db.select({ id: notes.id, label: notes.title, date: notes.date }).from(notes).where(eq(notes.userId, userId)).orderBy(desc(notes.updatedAt)),
    db.select({ id: workouts.id, name: workouts.name, date: workouts.date }).from(workouts).where(eq(workouts.userId, userId)).orderBy(desc(workouts.date)),
  ]);
  return [
    ...habitRows.map((row) => ({ ...row, type: "habit" as const })),
    ...metricRows.map((row) => ({ ...row, type: "metric_series" as const })),
    ...accountRows.map((row) => ({ ...row, type: "account" as const })),
    ...taskRows.map((row) => ({ ...row, type: "task" as const })),
    ...noteRows.map((row) => ({ id: row.id, type: "note" as const, label: row.label || row.date || "Untitled note" })),
    ...workoutRows.map((row) => ({ id: row.id, type: "workout" as const, label: row.name || `Workout ${row.date}` })),
  ];
}

async function resolveDecisionLinks(userId: string, decisionId: string): Promise<DecisionLink[]> {
  const rows = await db.select().from(decisionLinks).where(eq(decisionLinks.decisionId, decisionId)).orderBy(asc(decisionLinks.createdAt));
  if (rows.length === 0) return [];
  const idsFor = (type: DecisionLinkSourceType) => rows.filter((row) => row.sourceType === type).map((row) => row.sourceId);
  const [habitRows, metricRows, accountRows, taskRows, noteRows, workoutRows] = await Promise.all([
    idsFor("habit").length ? db.select({ id: habits.id, label: habits.name }).from(habits).where(and(eq(habits.userId, userId), inArray(habits.id, idsFor("habit")))) : Promise.resolve([]),
    idsFor("metric_series").length ? db.select({ id: metricSeries.id, label: metricSeries.name }).from(metricSeries).where(and(eq(metricSeries.userId, userId), inArray(metricSeries.id, idsFor("metric_series")))) : Promise.resolve([]),
    idsFor("account").length ? db.select({ id: accounts.id, label: accounts.name }).from(accounts).where(and(eq(accounts.userId, userId), inArray(accounts.id, idsFor("account")))) : Promise.resolve([]),
    idsFor("task").length ? db.select({ id: tasks.id, label: tasks.title }).from(tasks).where(and(eq(tasks.userId, userId), inArray(tasks.id, idsFor("task")))) : Promise.resolve([]),
    idsFor("note").length ? db.select({ id: notes.id, label: notes.title, date: notes.date }).from(notes).where(and(eq(notes.userId, userId), inArray(notes.id, idsFor("note")))) : Promise.resolve([]),
    idsFor("workout").length ? db.select({ id: workouts.id, name: workouts.name, date: workouts.date }).from(workouts).where(and(eq(workouts.userId, userId), inArray(workouts.id, idsFor("workout")))) : Promise.resolve([]),
  ]);
  const labels = new Map<string, string>();
  for (const row of habitRows) labels.set(`habit:${row.id}`, row.label);
  for (const row of metricRows) labels.set(`metric_series:${row.id}`, row.label);
  for (const row of accountRows) labels.set(`account:${row.id}`, row.label);
  for (const row of taskRows) labels.set(`task:${row.id}`, row.label);
  for (const row of noteRows) labels.set(`note:${row.id}`, row.label || row.date || "Untitled note");
  for (const row of workoutRows) labels.set(`workout:${row.id}`, row.name || `Workout ${row.date}`);
  return rows.map((row) => ({ id: row.id, sourceType: row.sourceType, sourceId: row.sourceId, role: row.role, label: labels.get(`${row.sourceType}:${row.sourceId}`) ?? null }));
}

function toReview(row: typeof decisionReviews.$inferSelect): DecisionReviewSummary {
  return {
    id: row.id,
    reviewedOn: row.reviewedOn,
    outcome: row.outcome,
    whatHappened: row.whatHappened,
    nextChange: row.nextChange,
  };
}

/** Recent decisions plus only their latest review: enough for the overview. */
export async function getDecisionSummaries(userId: string): Promise<DecisionSummary[]> {
  const rows = await db
    .select()
    .from(decisions)
    .where(eq(decisions.userId, userId))
    .orderBy(desc(decisions.decidedOn), desc(decisions.createdAt));
  if (rows.length === 0) return [];

  const reviewRows = await db
    .select()
    .from(decisionReviews)
    .where(inArray(decisionReviews.decisionId, rows.map((row) => row.id)))
    .orderBy(desc(decisionReviews.reviewedOn), desc(decisionReviews.createdAt));
  const latestByDecision = new Map<string, DecisionReviewSummary>();
  for (const review of reviewRows) {
    if (!latestByDecision.has(review.decisionId)) latestByDecision.set(review.decisionId, toReview(review));
  }

  return rows.map((row) => ({
    id: row.id,
    question: row.question,
    choice: row.choice,
    decidedOn: row.decidedOn,
    reviewDueOn: row.reviewDueOn,
    status: row.status,
    latestReview: latestByDecision.get(row.id) ?? null,
  }));
}

/** Full decision record and chronological review evidence, scoped to one user. */
export async function getDecisionDetail(userId: string, id: string): Promise<DecisionDetail | null> {
  const [decision] = await db
    .select()
    .from(decisions)
    .where(and(eq(decisions.id, id), eq(decisions.userId, userId)))
    .limit(1);
  if (!decision) return null;
  const [reviews, links] = await Promise.all([
    db.select().from(decisionReviews).where(eq(decisionReviews.decisionId, decision.id)).orderBy(desc(decisionReviews.reviewedOn), desc(decisionReviews.createdAt)),
    resolveDecisionLinks(userId, decision.id),
  ]);
  const mappedReviews = reviews.map(toReview);
  return {
    id: decision.id,
    question: decision.question,
    choice: decision.choice,
    context: decision.context,
    rationale: decision.rationale,
    assumptions: decision.assumptions,
    expectedOutcome: decision.expectedOutcome,
    links,
    decidedOn: decision.decidedOn,
    reviewDueOn: decision.reviewDueOn,
    status: decision.status,
    latestReview: mappedReviews[0] ?? null,
    reviews: mappedReviews,
  };
}
