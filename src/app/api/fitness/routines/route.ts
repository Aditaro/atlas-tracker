import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { routines } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { createRoutineSchema } from "@/lib/fitness/shared";
import { newId } from "@/lib/ids";

/** Create a routine. Client-supplied id, so a replayed create is a no-op. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = createRoutineSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const id = input.id ?? newId();

  const [{ nextSort }] = await db
    .select({ nextSort: sql<number>`coalesce(max(${routines.sort}), -1) + 1` })
    .from(routines)
    .where(eq(routines.userId, user.id));

  const [row] = await db
    .insert(routines)
    .values({
      id,
      userId: user.id,
      name: input.name,
      notes: input.notes || null,
      progressionPolicy: input.progressionPolicy,
      sort: nextSort,
    })
    .onConflictDoNothing()
    .returning({ id: routines.id });

  if (!row) {
    // A retry after a lost reply may carry newer wording: keep the latest.
    const [existing] = await db
      .update(routines)
      .set({ name: input.name, notes: input.notes || null, updatedAt: new Date() })
      .where(and(eq(routines.id, id), eq(routines.userId, user.id)))
      .returning({ id: routines.id });
    if (existing) return NextResponse.json({ id: existing.id, replayed: true });
    return NextResponse.json({ error: "Could not create" }, { status: 409 });
  }

  return NextResponse.json({ id: row.id }, { status: 201 });
}
