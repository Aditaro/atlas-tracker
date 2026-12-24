import { NextResponse } from "next/server";
import { db } from "@/db";
import { nutritionTargets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { targetsSchema } from "@/lib/nutrition/shared";
import { newId } from "@/lib/ids";
import { getTargets } from "@/lib/queries/nutrition";

/**
 * Set what you're aiming at. One row per user, so this upserts on `user_id`
 * rather than needing the caller to know whether a row exists yet.
 */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = targetsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const values = {
    kcal: input.kcal ?? null,
    proteinG: input.proteinG ?? null,
    carbsG: input.carbsG ?? null,
    fatG: input.fatG ?? null,
    fibreG: input.fibreG ?? null,
    sugarG: input.sugarG ?? null,
  };

  await db
    .insert(nutritionTargets)
    .values({ id: newId(), userId: user.id, ...values })
    .onConflictDoUpdate({
      target: nutritionTargets.userId,
      set: { ...values, updatedAt: new Date() },
    });

  return NextResponse.json(await getTargets(user.id));
}
