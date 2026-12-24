import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { challengeAttempts, challenges } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { userToday } from "@/lib/queries/today";

/** Archive an active attempt without deleting the record or its day history. */
export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  const today = userToday(user.timezone);
  const summary = (await getChallengeSummaries(user.id, today)).find((challenge) => challenge.id === id);
  if (!summary?.attempt || summary.attempt.outcome !== "in_progress") {
    return NextResponse.json({ error: "This challenge has no active attempt." }, { status: 409 });
  }
  const result = await db.transaction(async (tx) => {
    const closed = await tx.update(challengeAttempts)
      .set({ outcome: "abandoned", endedOn: today, updatedAt: new Date() })
      .where(and(eq(challengeAttempts.id, summary.attempt!.id), eq(challengeAttempts.outcome, "in_progress")))
      .returning({ id: challengeAttempts.id });
    if (closed.length !== 1) return false;
    await tx.update(challenges).set({ status: "abandoned", updatedAt: new Date() })
      .where(and(eq(challenges.id, id), eq(challenges.userId, user.id)));
    return true;
  });
  if (!result) return NextResponse.json({ error: "That attempt was already closed." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
