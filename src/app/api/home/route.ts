import { NextResponse } from "next/server";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { homeSchema } from "@/lib/home-parts";

/** What Home shows and in what order. An empty list puts it back the way it started. */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = homeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the request" }, { status: 400 });
  const homeParts = parsed.data.parts;
  await db.insert(userPreferences).values({ userId: user.id, homeParts }).onConflictDoUpdate({ target: userPreferences.userId, set: { homeParts, updatedAt: new Date() } });
  return NextResponse.json({ ok: true });
}
