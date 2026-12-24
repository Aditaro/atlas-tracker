import { and, eq, isNotNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { accounts, minimumChecks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { startOfMonth } from "@/lib/dates";
import { isUuid } from "@/lib/ids";
import { userToday } from "@/lib/queries/today";

/** Tick or untick "I kept the minimum this month". */
export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  const parsed = z.object({ kept: z.boolean() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the request" }, { status: 400 });
  const [account] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, user.id), isNotNull(accounts.keepMinimumMinor)));
  if (!account) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  const month = startOfMonth(userToday(user.timezone));
  if (parsed.data.kept) await db.insert(minimumChecks).values({ accountId: id, month }).onConflictDoNothing();
  else await db.delete(minimumChecks).where(and(eq(minimumChecks.accountId, id), eq(minimumChecks.month, month)));
  return NextResponse.json({ ok: true });
}
