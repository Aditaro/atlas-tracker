import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { challengeAttempts, challengeDays, challengeRuleLogs, challengeRules, challenges, xpEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isRuleSatisfied } from "@/lib/challenges";
import { challengeCheckInSchema } from "@/lib/challenges-shared";
import { diffDays } from "@/lib/dates";
import { isUuid, newId } from "@/lib/ids";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { userToday } from "@/lib/queries/today";
import { xpForAction } from "@/lib/xp";

/**
 * Save a manual check-in for today. The date is intentionally server-derived:
 * backfilling a challenge would make strict-mode history and streaks lie.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });

  const parsed = challengeCheckInSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the entries", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const input = parsed.data;
  const today = userToday(user.timezone);
  if (input.date !== today) {
    return NextResponse.json({ error: "Challenges can only be checked in for today." }, { status: 400 });
  }
  if (new Set(input.logs.map((log) => log.ruleId)).size !== input.logs.length) {
    return NextResponse.json({ error: "Each rule can be recorded once." }, { status: 400 });
  }

  const [challenge] = await db
    .select({ id: challenges.id, durationDays: challenges.durationDays })
    .from(challenges)
    .where(and(eq(challenges.id, id), eq(challenges.userId, user.id), eq(challenges.status, "active")))
    .limit(1);
  if (!challenge) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });

  const summary = (await getChallengeSummaries(user.id, today)).find((item) => item.id === id);
  if (!summary?.attempt || summary.attempt.outcome !== "in_progress") {
    return NextResponse.json({ error: "This challenge does not have an active attempt." }, { status: 409 });
  }
  if (summary.progress?.mustRestart) {
    return NextResponse.json({ error: "A previous strict day was missed. Restart this attempt before checking in." }, { status: 409 });
  }
  const dayIndex = diffDays(today, summary.attempt.startedOn) + 1;
  if (dayIndex < 1 || dayIndex > challenge.durationDays) {
    return NextResponse.json({ error: "This attempt is not open today." }, { status: 409 });
  }

  const rules = await db
    .select({ id: challengeRules.id, kind: challengeRules.kind, targetValue: challengeRules.targetValue })
    .from(challengeRules)
    .where(eq(challengeRules.challengeId, id));
  const ruleIds = new Set(rules.map((rule) => rule.id));
  if (input.logs.some((log) => !ruleIds.has(log.ruleId))) {
    return NextResponse.json({ error: "One of those rules does not belong to this challenge." }, { status: 400 });
  }

  const result = await db.transaction(async (tx) => {
    const [day] = await tx
      .insert(challengeDays)
      .values({ id: newId(), attemptId: summary.attempt!.id, date: today, dayIndex, note: input.note || null })
      .onConflictDoUpdate({
        target: [challengeDays.attemptId, challengeDays.date],
        set: { note: input.note || null, updatedAt: new Date() },
      })
      .returning({ id: challengeDays.id });
    for (const log of input.logs) {
      // A written rule is kept by having written something.
      const written = rules.some((rule) => rule.id === log.ruleId && rule.kind === "note");
      const entry = written ? { done: Boolean(log.note), value: null, note: log.note || null } : { done: log.done ?? false, value: log.value ?? null, note: null };
      await tx.insert(challengeRuleLogs).values({
        id: newId(),
        challengeDayId: day.id,
        ruleId: log.ruleId,
        ...entry,
      }).onConflictDoUpdate({
        target: [challengeRuleLogs.challengeDayId, challengeRuleLogs.ruleId],
        set: { ...entry, updatedAt: new Date() },
      });
    }
    const savedLogs = await tx
      .select({ ruleId: challengeRuleLogs.ruleId, done: challengeRuleLogs.done, value: challengeRuleLogs.value })
      .from(challengeRuleLogs)
      .where(and(eq(challengeRuleLogs.challengeDayId, day.id), inArray(challengeRuleLogs.ruleId, rules.map((rule) => rule.id))));
    const savedByRule = new Map(savedLogs.map((log) => [log.ruleId, log]));
    const passed = rules.every((rule) => {
      const saved = savedByRule.get(rule.id);
      return isRuleSatisfied(
        { ...rule, targetValue: rule.targetValue ?? undefined },
        saved ? { ...saved, value: saved.value ?? undefined } : undefined,
      );
    });
    await tx.update(challengeDays).set({ status: passed ? "passed" : "pending", updatedAt: new Date() }).where(eq(challengeDays.id, day.id));
    if (passed) {
      // The unique source event makes a save/retry converge on one award.
      await tx.insert(xpEvents).values({
        id: newId(), userId: user.id, sourceType: "challenge_day", sourceId: day.id,
        amount: xpForAction("challenge_day"), reason: "challenge_completed",
      }).onConflictDoNothing();
      if (dayIndex === challenge.durationDays) {
        // Claim the active attempt before changing the parent challenge. An
        // abandon/restart may have closed it after the read above; without
        // this gate, a stale final-day request could resurrect it as complete.
        const completedAttempt = await tx.update(challengeAttempts).set({ outcome: "completed", endedOn: today, updatedAt: new Date() })
          .where(and(eq(challengeAttempts.id, summary.attempt!.id), eq(challengeAttempts.outcome, "in_progress")));
        if (completedAttempt.count === 1) {
          await tx.update(challenges).set({ status: "completed", updatedAt: new Date() })
            .where(and(eq(challenges.id, id), eq(challenges.userId, user.id)));
        }
      }
    } else {
      // A correction that re-opens the checklist must not leave earned XP
      // behind. This mirrors the habit check-in's reversible UX.
      await tx.delete(xpEvents).where(and(
        eq(xpEvents.sourceType, "challenge_day"),
        eq(xpEvents.sourceId, day.id),
        eq(xpEvents.reason, "challenge_completed"),
      ));
    }
    return { dayId: day.id, passed };
  });
  return NextResponse.json(result);
}
