import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { challenges } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { forgetSource } from "@/lib/queries/forget-source";

/** Delete for good. Attempts, days, rules and logs cascade; goal links to the challenge are removed too. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  const deleted = await db.transaction(async (tx) => {
    const rows = await tx.delete(challenges).where(and(eq(challenges.id, id), eq(challenges.userId, user.id))).returning({ id: challenges.id });
    if (rows.length === 0) return false;
    await forgetSource(tx, "challenge", id);
    return true;
  });
  return deleted ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Challenge not found" }, { status: 404 });
}
