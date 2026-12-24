import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { reminderPlan } from "@/lib/queries/reminders";
import { userToday } from "@/lib/queries/today";

/** Everything the phone needs to keep reminding you while Atlas is completely closed. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ items: await reminderPlan(user.id, userToday(user.timezone)) });
}
