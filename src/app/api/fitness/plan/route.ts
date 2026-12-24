import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { planOverrides, routines, routineSchedule } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { getWeekPlan } from "@/lib/queries/fitness";
import { userToday } from "@/lib/queries/today";

/**
 * Two ways to change the plan, and they mean different things.
 *
 *  - `weekday` changes the WEEKLY PLAN: every Monday from now on.
 *  - `date` changes ONE DAY: sick, travelling, or shifting a session, without
 *    touching the shape of the week.
 *
 * `routineId: null` on a date means REST — a deliberate answer, distinct from
 * having no override at all, which is why it is a row rather than an absence.
 */
const schema = z.union([
  z.object({
    weekday: z.number().int().min(0).max(6),
    routineId: z.string().uuid().nullable(),
  }),
  z.object({
    date: z.string().refine(isValidDateString, "Expected YYYY-MM-DD"),
    routineId: z.string().uuid().nullable(),
    /** Drop the override entirely and fall back to the weekly plan. */
    clear: z.boolean().optional(),
  }),
]);

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", detail: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const input = parsed.data;

  // Scope the routine to this user before pointing anything at it.
  if (input.routineId) {
    const [routine] = await db
      .select({ id: routines.id })
      .from(routines)
      .where(and(eq(routines.id, input.routineId), eq(routines.userId, user.id)))
      .limit(1);
    if (!routine) {
      return NextResponse.json({ error: "Routine not found" }, { status: 404 });
    }
  }

  if ("weekday" in input) {
    if (input.routineId === null) {
      await db
        .delete(routineSchedule)
        .where(
          and(
            eq(routineSchedule.userId, user.id),
            eq(routineSchedule.weekday, input.weekday),
          ),
        );
    } else {
      await db
        .insert(routineSchedule)
        .values({
          id: newId(),
          userId: user.id,
          weekday: input.weekday,
          routineId: input.routineId,
        })
        .onConflictDoUpdate({
          target: [routineSchedule.userId, routineSchedule.weekday],
          set: { routineId: input.routineId, updatedAt: new Date() },
        });
    }
  } else if (input.clear) {
    await db
      .delete(planOverrides)
      .where(
        and(eq(planOverrides.userId, user.id), eq(planOverrides.date, input.date)),
      );
  } else {
    await db
      .insert(planOverrides)
      .values({
        id: newId(),
        userId: user.id,
        date: input.date,
        routineId: input.routineId,
      })
      .onConflictDoUpdate({
        target: [planOverrides.userId, planOverrides.date],
        set: { routineId: input.routineId, updatedAt: new Date() },
      });
  }

  return NextResponse.json(await getWeekPlan(user.id, userToday(user.timezone)));
}
