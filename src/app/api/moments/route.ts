import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMoments } from "@/lib/queries/moments";
import { userToday } from "@/lib/queries/today";

/** Everything you hold that has a full-screen moment. The screen knows which it has shown. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const today = userToday(user.timezone);
  return NextResponse.json({ today, moments: await getMoments(user.id, today) });
}
