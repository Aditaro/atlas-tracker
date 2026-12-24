import "server-only";

import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { challengeAttempts, challengeDays, challengeRuleLogs, challengeRules, challenges } from "@/db/schema";
import { computeAttemptProgress, type ChallengeRuleKind } from "@/lib/challenges";
import type { DateString } from "@/lib/dates";

export type ChallengeSummary = {
  id: string;
  name: string;
  description: string | null;
  durationDays: number;
  strictMode: boolean;
  attempt: { id: string; attemptNo: number; startedOn: string; outcome: "in_progress" | "completed" | "failed" | "abandoned" } | null;
  progress: ReturnType<typeof computeAttemptProgress> | null;
  rules: { id: string; label: string; kind: ChallengeRuleKind; targetValue: number | null; unit: string | null }[];
  todayLogs: { ruleId: string; done: boolean; value: number | null; note: string | null }[];
  todayPassed: boolean;
  /** What you wrote on this attempt's earlier days, newest first. */
  notes: { date: DateString; text: string }[];
};

/**
 * A compact read model for the Challenges screen. It intentionally derives
 * missed-day state rather than writing it during a GET: a read must never
 * silently end or restart an attempt.
 */
export async function getChallengeSummaries(userId: string, today: DateString): Promise<ChallengeSummary[]> {
  const challengeRows = await db
    .select({ id: challenges.id, name: challenges.name, description: challenges.description, durationDays: challenges.durationDays, strictMode: challenges.strictMode })
    .from(challenges)
    .where(eq(challenges.userId, userId))
    .orderBy(asc(challenges.status), desc(challenges.createdAt));

  if (challengeRows.length === 0) return [];
  const ids = challengeRows.map((challenge) => challenge.id);
  const [attemptRows, ruleRows] = await Promise.all([
    db.select({ id: challengeAttempts.id, challengeId: challengeAttempts.challengeId, attemptNo: challengeAttempts.attemptNo, startedOn: challengeAttempts.startedOn, outcome: challengeAttempts.outcome, createdAt: challengeAttempts.createdAt })
      .from(challengeAttempts).where(inArray(challengeAttempts.challengeId, ids)).orderBy(desc(challengeAttempts.attemptNo)),
    db.select({ id: challengeRules.id, challengeId: challengeRules.challengeId, label: challengeRules.label, kind: challengeRules.kind, targetValue: challengeRules.targetValue, unit: challengeRules.unit, sort: challengeRules.sort })
      .from(challengeRules).where(inArray(challengeRules.challengeId, ids)).orderBy(asc(challengeRules.sort)),
  ]);
  const attemptsByChallenge = new Map<string, typeof attemptRows>();
  for (const attempt of attemptRows) {
    const group = attemptsByChallenge.get(attempt.challengeId) ?? [];
    group.push(attempt);
    attemptsByChallenge.set(attempt.challengeId, group);
  }
  // In-progress is the current attempt; otherwise show the most recent
  // completed/failed one so history is still useful rather than invisible.
  const selected = challengeRows.flatMap((challenge) => {
    const attempts = attemptsByChallenge.get(challenge.id) ?? [];
    const attempt = attempts.find((item) => item.outcome === "in_progress") ?? attempts[0];
    return attempt ? [attempt] : [];
  });
  const attemptIds = selected.map((attempt) => attempt.id);
  const dayRows = attemptIds.length
    ? await db.select({ id: challengeDays.id, attemptId: challengeDays.attemptId, date: challengeDays.date, status: challengeDays.status })
      .from(challengeDays).where(inArray(challengeDays.attemptId, attemptIds))
    : [];
  const dayIds = dayRows.map((day) => day.id);
  const logRows = dayIds.length
    ? await db.select({ challengeDayId: challengeRuleLogs.challengeDayId, ruleId: challengeRuleLogs.ruleId, done: challengeRuleLogs.done, value: challengeRuleLogs.value, note: challengeRuleLogs.note })
      .from(challengeRuleLogs).where(inArray(challengeRuleLogs.challengeDayId, dayIds))
    : [];
  const logsByDay = new Map<string, typeof logRows>();
  for (const log of logRows) {
    const group = logsByDay.get(log.challengeDayId) ?? [];
    group.push(log);
    logsByDay.set(log.challengeDayId, group);
  }
  const daysByAttempt = new Map<string, typeof dayRows>();
  for (const day of dayRows) {
    const group = daysByAttempt.get(day.attemptId) ?? [];
    group.push(day);
    daysByAttempt.set(day.attemptId, group);
  }
  const rulesByChallenge = new Map<string, typeof ruleRows>();
  for (const rule of ruleRows) {
    const group = rulesByChallenge.get(rule.challengeId) ?? [];
    group.push(rule);
    rulesByChallenge.set(rule.challengeId, group);
  }

  return challengeRows.map((challenge) => {
    const attempt = selected.find((item) => item.challengeId === challenge.id) ?? null;
    const rules = rulesByChallenge.get(challenge.id) ?? [];
    const days = attempt ? daysByAttempt.get(attempt.id) ?? [] : [];
    const progress = attempt
      ? computeAttemptProgress({
          startedOn: attempt.startedOn,
          durationDays: challenge.durationDays,
          strictMode: challenge.strictMode,
          rules: rules.map((rule) => ({ ...rule, targetValue: rule.targetValue ?? undefined })),
          dayLogs: days.map((day) => ({ date: day.date, logs: (logsByDay.get(day.id) ?? []).map((log) => ({ ruleId: log.ruleId, done: log.done, value: log.value ?? undefined })) })),
        }, { today })
      : null;
    const todayDay = days.find((day) => day.date === today);
    return {
      ...challenge,
      attempt: attempt ? { id: attempt.id, attemptNo: attempt.attemptNo, startedOn: attempt.startedOn, outcome: attempt.outcome } : null,
      progress,
      rules: rules.map(({ id, label, kind, targetValue, unit }) => ({ id, label, kind, targetValue, unit })),
      todayLogs: (todayDay ? logsByDay.get(todayDay.id) ?? [] : []).map(({ ruleId, done, value, note }) => ({ ruleId, done, value, note })),
      todayPassed: todayDay?.status === "passed",
      notes: days.filter((day) => day.date < today).sort((a, b) => b.date.localeCompare(a.date)).flatMap((day) => (logsByDay.get(day.id) ?? []).flatMap((log) => (log.note ? [{ date: day.date, text: log.note }] : []))),
    } satisfies ChallengeSummary;
  });
}
