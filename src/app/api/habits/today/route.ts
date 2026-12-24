import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getProgress } from "@/lib/queries/progress";
import { getTodayHabits, userToday } from "@/lib/queries/today";

/** Today's habits plus progression — the shape the Today card keeps in cache. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const today = userToday(user.timezone);
  const [habits, progression] = await Promise.all([
    getTodayHabits(user.id, today),
    getProgress(user.id),
  ]);

  return NextResponse.json({ habits, progression, today });
}
