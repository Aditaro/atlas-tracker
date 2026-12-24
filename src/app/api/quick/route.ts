import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getQuick } from "@/lib/queries/quick";

/** Everything you're tracking today, for the sheet behind the plus. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(await getQuick(user));
}

const schema = z.object({ hidden: z.array(z.string().regex(/^[a-z]+(:[0-9a-f-]{36})?$/)).max(500) });

/** What you'd rather not see there. */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the request" }, { status: 400 });
  const quickHidden = [...new Set(parsed.data.hidden)];
  await db.insert(userPreferences).values({ userId: user.id, quickHidden }).onConflictDoUpdate({ target: userPreferences.userId, set: { quickHidden, updatedAt: new Date() } });
  return NextResponse.json({ ok: true });
}
