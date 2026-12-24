import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { habitSlips, habits } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { slipInputSchema } from "@/lib/habits-shared";
import { userToday } from "@/lib/queries/today";

/** Log one break-habit occurrence. Slips deliberately never touch the XP ledger. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = slipInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the slip", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const [habit] = await db
    .select({ id: habits.id, kind: habits.kind })
    .from(habits)
    .where(and(eq(habits.id, input.habitId), eq(habits.userId, user.id)))
    .limit(1);

  if (!habit) {
    return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }
  if (habit.kind !== "break") {
    return NextResponse.json(
      { error: "Slips belong to break habits" },
      { status: 400 },
    );
  }
  if (input.date > userToday(user.timezone)) {
    return NextResponse.json(
      { error: "That day hasn't happened yet." },
      { status: 400 },
    );
  }

  const [row] = await db
    .insert(habitSlips)
    .values({
      id: input.id,
      habitId: input.habitId,
      date: input.date,
      note: input.note,
      trigger: input.trigger || null,
      mood: input.mood || null,
    })
    .onConflictDoNothing()
    .returning({ id: habitSlips.id });

  if (row) return NextResponse.json({ id: row.id }, { status: 201 });

  const [existing] = await db
    .select({ id: habitSlips.id })
    .from(habitSlips)
    .where(
      and(eq(habitSlips.id, input.id), eq(habitSlips.habitId, input.habitId)),
    )
    .limit(1);
  if (existing) return NextResponse.json({ id: existing.id, replayed: true });

  return NextResponse.json({ error: "Could not save slip" }, { status: 409 });
}
