import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { dueReminders } from "@/lib/queries/reminders";
import { userToday } from "@/lib/queries/today";

/** Read-only: what is due right now. The client decides how to show it. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const today = userToday(user.timezone);
  const due = await dueReminders(user.id, today, user.timezone);
  return NextResponse.json({ due, today });
}
