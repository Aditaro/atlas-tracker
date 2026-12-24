import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { rewardClaims, rewards } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getProgress, lockBalance } from "@/lib/queries/progress";

/** Take the treat: pays its price now. The claim's own id makes a repeated tap count once. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = z.object({ claimId: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the request" }, { status: 400 });
  const status = await db.transaction(async (tx) => {
    await lockBalance(tx, user.id);
    const [reward] = await tx.select().from(rewards).where(and(eq(rewards.id, id), eq(rewards.userId, user.id))).limit(1);
    if (!reward) return 404;
    const [already] = await tx.select({ userId: rewardClaims.userId }).from(rewardClaims).where(eq(rewardClaims.id, parsed.data.claimId)).limit(1);
    if (already) return already.userId === user.id ? 200 : 409;
    if ((await getProgress(user.id, tx)).coins < reward.cost) return 409;
    await tx.insert(rewardClaims).values({ id: parsed.data.claimId, userId: user.id, name: reward.name, cost: reward.cost });
    return 200;
  });
  return NextResponse.json(status === 200 ? { ok: true } : { error: status === 404 ? "Not found" : "Not enough coins yet." }, { status });
}

/** Stop offering it. What you already took stays in the list, at the price it had. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rows = await db.delete(rewards).where(and(eq(rewards.id, id), eq(rewards.userId, user.id))).returning({ id: rewards.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
