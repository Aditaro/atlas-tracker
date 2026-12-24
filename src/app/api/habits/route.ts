import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { habits } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { habitInputSchema } from "@/lib/habits-shared";
import { isUuid, newId } from "@/lib/ids";
import { areaFor } from "@/lib/progress";

/**
 * Create a habit.
 *
 * The client supplies the id, so a retried or replayed request lands on the
 * same row instead of creating a second habit — the same contract as the log
 * endpoint, and what makes the offline outbox safe.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = habitInputSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const id = isUuid(body?.id) ? body.id : newId();

  // New habits go to the end of the list rather than the top.
  const [{ nextSort }] = await db
    .select({
      nextSort: sql<number>`coalesce(max(${habits.sort}), -1) + 1`,
    })
    .from(habits)
    .where(eq(habits.userId, user.id));

  const [row] = await db
    .insert(habits)
    .values({
      id,
      userId: user.id,
      name: input.name,
      description: input.description || null,
      kind: input.kind,
      breakMode: input.kind === "break" ? input.breakMode : null,
      dailyCap:
        input.kind === "break" && input.breakMode === "limit"
          ? input.dailyCap
          : null,
      scheduleJson: input.schedule,
      unit: input.kind === "build" ? input.unit || null : null,
      targetValue: input.targetValue,
      difficulty: input.difficulty,
      area: input.area ?? areaFor(input.name),
      sort: nextSort,
    })
    .onConflictDoNothing()
    .returning({ id: habits.id });

  // onConflictDoNothing returns nothing when the id already existed, which is
  // a replay — report it as success, since the intended state is the state.
  if (!row) {
    const [existing] = await db
      .select({ id: habits.id })
      .from(habits)
      .where(and(eq(habits.id, id), eq(habits.userId, user.id)))
      .limit(1);
    if (existing) return NextResponse.json({ id: existing.id, replayed: true });
    return NextResponse.json({ error: "Could not create" }, { status: 409 });
  }

  return NextResponse.json({ id: row.id }, { status: 201 });
}
