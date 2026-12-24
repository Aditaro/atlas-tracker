import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const schema = z.object({ monthlyMinor: z.number().int().positive().max(1_000_000_000).nullable() });

/** What you put towards the wish list each month. Null clears it. */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the amount" }, { status: 400 });
  const wishMonthlyMinor = parsed.data.monthlyMinor;
  await db.insert(userPreferences).values({ userId: user.id, wishMonthlyMinor }).onConflictDoUpdate({ target: userPreferences.userId, set: { wishMonthlyMinor, updatedAt: new Date() } });
  return NextResponse.json({ ok: true });
}
