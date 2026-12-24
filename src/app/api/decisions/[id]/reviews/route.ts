import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { decisionReviews, decisions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { canReviewDecision, statusAfterDecisionReview } from "@/lib/decisions";
import { decisionReviewInputSchema } from "@/lib/decisions-shared";
import { isUuid, newId } from "@/lib/ids";

/** Append what happened; never overwrite the choice or rationale that preceded it. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id: decisionId } = await ctx.params;
  if (!isUuid(decisionId)) return NextResponse.json({ error: "Decision not found" }, { status: 404 });
  const parsed = decisionReviewInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the review", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const input = parsed.data;
  const [decision] = await db
    .select({ id: decisions.id, decidedOn: decisions.decidedOn, status: decisions.status })
    .from(decisions)
    .where(and(eq(decisions.id, decisionId), eq(decisions.userId, user.id)))
    .limit(1);
  if (!decision) return NextResponse.json({ error: "Decision not found" }, { status: 404 });
  if (!canReviewDecision(decision.decidedOn, input.reviewedOn)) {
    return NextResponse.json({ error: "A review cannot predate the decision." }, { status: 400 });
  }
  const reviewId = input.id ?? newId();
  const result = await db.transaction(async (tx) => {
    const [review] = await tx
      .insert(decisionReviews)
      .values({ id: reviewId, decisionId, ...input })
      .onConflictDoNothing()
      .returning({ id: decisionReviews.id });
    if (!review) return false;
    const nextStatus = statusAfterDecisionReview(decision.status, input.outcome);
    if (nextStatus !== decision.status) {
      await tx
        .update(decisions)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(and(eq(decisions.id, decisionId), eq(decisions.userId, user.id)));
    }
    return true;
  });
  if (result) return NextResponse.json({ id: reviewId }, { status: 201 });

  const [existing] = await db
    .select({ id: decisionReviews.id })
    .from(decisionReviews)
    .where(and(eq(decisionReviews.id, reviewId), eq(decisionReviews.decisionId, decisionId)))
    .limit(1);
  if (existing) return NextResponse.json({ id: reviewId, replayed: true });
  return NextResponse.json({ error: "Could not save review" }, { status: 409 });
}
