import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { challengeAttempts, challengeDays, challenges } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { restartDate } from "@/lib/challenges";
import { isUuid, newId } from "@/lib/ids";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { userToday } from "@/lib/queries/today";

/** Close a derived strict failure and preserve it before starting attempt n + 1. */
export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  const today = userToday(user.timezone);
  const summary = (await getChallengeSummaries(user.id, today)).find((challenge) => challenge.id === id);
  if (!summary?.attempt || !summary.progress?.mustRestart || !summary.progress.failedOn || summary.attempt.outcome !== "in_progress") {
    return NextResponse.json({ error: "This challenge does not need a strict restart." }, { status: 409 });
  }
  const restartedOn = restartDate(summary.progress, today);
  const result = await db.transaction(async (tx) => {
    const closed = await tx.update(challengeAttempts)
      .set({ outcome: "failed", endedOn: summary.progress!.failedOn, updatedAt: new Date() })
      .where(and(eq(challengeAttempts.id, summary.attempt!.id), eq(challengeAttempts.outcome, "in_progress")))
      .returning({ id: challengeAttempts.id });
    if (closed.length !== 1) return null;
    // A missed day needs a durable history row even if it had no partial logs.
    await tx.insert(challengeDays).values({
      id: newId(), attemptId: summary.attempt!.id, date: summary.progress!.failedOn!,
      dayIndex: summary.progress!.failedOnDayIndex!, status: "failed",
    }).onConflictDoUpdate({
      target: [challengeDays.attemptId, challengeDays.date],
      set: { status: "failed", updatedAt: new Date() },
    });
    const [attempt] = await tx.insert(challengeAttempts).values({
      id: newId(), challengeId: id, attemptNo: summary.attempt!.attemptNo + 1, startedOn: restartedOn,
    }).returning({ id: challengeAttempts.id, attemptNo: challengeAttempts.attemptNo });
    await tx.update(challenges).set({ status: "active", updatedAt: new Date() })
      .where(and(eq(challenges.id, id), eq(challenges.userId, user.id)));
    return attempt;
  });
  if (!result) return NextResponse.json({ error: "That attempt was already closed." }, { status: 409 });
  return NextResponse.json({ ...result, startedOn: restartedOn }, { status: 201 });
}
