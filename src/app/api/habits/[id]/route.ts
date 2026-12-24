import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { habits } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { habitInputSchema } from "@/lib/habits-shared";
import { isUuid } from "@/lib/ids";
import { forgetSource } from "@/lib/queries/forget-source";

/** Edit a habit. */
export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }
  const parsed = habitInputSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;

  // Scoped by user id as well as row id — never trust the path alone.
  const [row] = await db
    .update(habits)
    .set({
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
      area: input.area,
      updatedAt: new Date(),
    })
    .where(and(eq(habits.id, id), eq(habits.userId, user.id)))
    .returning({ id: habits.id });

  if (!row) {
    return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }

  return NextResponse.json({ id: row.id });
}

/**
 * Archive or restore; the history stays. With ?forever=1 the habit and its whole history go.
 * XP already earned from it is kept: it was earned.
 */
export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }
  const params = new URL(request.url).searchParams;
  if (params.get("forever") === "1") {
    const gone = await db.transaction(async (tx) => {
      const rows = await tx.delete(habits).where(and(eq(habits.id, id), eq(habits.userId, user.id))).returning({ id: habits.id });
      if (rows.length) await forgetSource(tx, "habit", id);
      return rows.length > 0;
    });
    return gone ? NextResponse.json({ id, deleted: true }) : NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }
  const restore = params.get("restore") === "1";

  const [row] = await db
    .update(habits)
    .set({ archived: !restore, updatedAt: new Date() })
    .where(and(eq(habits.id, id), eq(habits.userId, user.id)))
    .returning({ id: habits.id, archived: habits.archived });

  if (!row) {
    return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }

  return NextResponse.json(row);
}
