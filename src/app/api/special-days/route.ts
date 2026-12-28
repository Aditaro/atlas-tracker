import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { specialDays } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { userToday } from "@/lib/queries/today";
import { checkSpecialDay } from "@/lib/special-days";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const checked = checkSpecialDay(await request.json().catch(() => null), userToday(user.timezone));
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });
  const { id: clientId, ...values } = checked.data;
  const id = clientId ?? newId();
  const [row] = await db.insert(specialDays).values({ ...values, id, userId: user.id }).onConflictDoNothing().returning({ id: specialDays.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: specialDays.id }).from(specialDays).where(and(eq(specialDays.id, id), eq(specialDays.userId, user.id))).limit(1);
  return mine ? NextResponse.json({ id: mine.id, replayed: true }) : NextResponse.json({ error: "You already have one with that name" }, { status: 409 });
}
