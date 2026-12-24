import { NextResponse } from "next/server";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getQuick } from "@/lib/queries/quick";
import { quickSettingsSchema } from "@/lib/quick-shared";

/** Everything you're tracking today, for the sheet behind the plus. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(await getQuick(user));
}

/** What shows there, in what order, and the shortcuts across the top. Only what you send changes. */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = quickSettingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the request" }, { status: 400 });
  const { hidden, order, links } = parsed.data;
  // Drizzle leaves out whatever is undefined.
  const change = { quickHidden: hidden && [...new Set(hidden)], quickOrder: order, quickLinks: links && [...new Set(links)] };
  await db.insert(userPreferences).values({ userId: user.id, ...change }).onConflictDoUpdate({ target: userPreferences.userId, set: { ...change, updatedAt: new Date() } });
  return NextResponse.json({ ok: true });
}
