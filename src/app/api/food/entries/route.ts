import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { foodEntries, foods } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logEntrySchema } from "@/lib/nutrition/shared";
import { newId } from "@/lib/ids";
import { getFoodDay } from "@/lib/queries/nutrition";
import { userToday } from "@/lib/queries/today";

/**
 * Log something you ate.
 *
 * The hot path — this is the button you press several times a day. Client
 * supplies the id, so a retry lands on the same row rather than logging your
 * lunch twice.
 *
 * Deliberately NOT unique on (food, date): eating the same thing twice in a
 * day is normal, and collapsing those would be wrong. Idempotency comes from
 * the id alone, which is exactly what an offline replay carries.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = logEntrySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", detail: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const id = input.id ?? newId();

  const today = userToday(user.timezone);
  if (input.date > today) {
    return NextResponse.json(
      { error: "That day hasn't happened yet." },
      { status: 400 },
    );
  }

  // Scope the food to this user before recording anything against it.
  const [food] = await db
    .select({ id: foods.id })
    .from(foods)
    .where(and(eq(foods.id, input.foodId), eq(foods.userId, user.id)))
    .limit(1);

  if (!food) {
    return NextResponse.json({ error: "Food not found" }, { status: 404 });
  }

  await db
    .insert(foodEntries)
    .values({
      id,
      userId: user.id,
      foodId: input.foodId,
      date: input.date,
      amount: input.amount,
      note: input.note || null,
    })
    // A replay carries the same id: update rather than duplicate, so a
    // corrected amount also lands through the same path.
    //
    // The `where` is load-bearing, not decoration. Without it a POST carrying
    // SOMEONE ELSE'S entry id conflicts on the primary key and the update runs
    // unscoped — overwriting their row. The conflict target is a global key,
    // so ownership has to be re-asserted here.
    .onConflictDoUpdate({
      target: foodEntries.id,
      set: { amount: input.amount, note: input.note || null, updatedAt: new Date() },
      where: eq(foodEntries.userId, user.id),
    });

  // The recomputed day is the response, so the client never guesses a total.
  return NextResponse.json(await getFoodDay(user.id, input.date));
}
