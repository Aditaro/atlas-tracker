import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { exercises, routineExercises, routines } from "@/db/schema";

export type RoutineText = { id: string; name: string; text: string };

/** Each routine as the text you'd write for it: your own wording if saved, else a line per exercise. */
export async function getRoutineTexts(userId: string): Promise<RoutineText[]> {
  const rows = await db
    .select({
      id: routines.id, name: routines.name, notes: routines.notes,
      exercise: exercises.name, sets: routineExercises.targetSets, reps: routineExercises.targetReps, kg: routineExercises.targetWeightKg,
    })
    .from(routines)
    .leftJoin(routineExercises, eq(routineExercises.routineId, routines.id))
    .leftJoin(exercises, eq(exercises.id, routineExercises.exerciseId))
    .where(and(eq(routines.userId, userId), eq(routines.archived, false)))
    .orderBy(asc(routines.sort), asc(routines.name), asc(routineExercises.sort));
  const out = new Map<string, RoutineText & { own: boolean }>();
  for (const r of rows) {
    const item = out.get(r.id) ?? { id: r.id, name: r.name, text: r.notes ?? "", own: Boolean(r.notes) };
    if (!item.own && r.exercise) {
      const amount = [r.sets && r.reps ? `${r.sets}x${r.reps}` : r.sets ? `${r.sets} sets` : "", r.kg ? `${r.kg}kg` : ""].filter(Boolean).join(" ");
      item.text += `${item.text ? "\n" : ""}${r.exercise}${amount ? ` ${amount}` : ""}`;
    }
    out.set(r.id, item);
  }
  return [...out.values()].map(({ id, name, text }) => ({ id, name, text }));
}
