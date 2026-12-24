import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { exercises, routineExercises, routines } from "@/db/schema";
import { lineText } from "@/lib/fitness/routine-text";

export type RoutineText = { id: string; name: string; text: string };

/** Each routine as the text you'd write for it: your own wording, then a line for each exercise older versions kept in rows of their own. */
export async function getRoutineTexts(userId: string): Promise<RoutineText[]> {
  const rows = await db
    .select({
      id: routines.id, name: routines.name, notes: routines.notes,
      exercise: exercises.name, sets: routineExercises.targetSets, reps: routineExercises.targetReps, kg: routineExercises.targetWeightKg, seconds: routineExercises.targetDurationS, metres: routineExercises.targetDistanceM, perSide: routineExercises.perSide, from: routineExercises.repsMin, to: routineExercises.repsMax,
      rest: routineExercises.restSeconds, together: routineExercises.supersetGroup, step: routineExercises.incrementKg,
    })
    .from(routines)
    .leftJoin(routineExercises, eq(routineExercises.routineId, routines.id))
    .leftJoin(exercises, eq(exercises.id, routineExercises.exerciseId))
    .where(and(eq(routines.userId, userId), eq(routines.archived, false)))
    .orderBy(asc(routines.sort), asc(routines.name), asc(routineExercises.sort));
  const out = new Map<string, RoutineText & { own: string }>();
  for (const r of rows) {
    const item = out.get(r.id) ?? { id: r.id, name: r.name, text: r.notes ?? "", own: (r.notes ?? "").toLowerCase() };
    if (r.exercise && !item.own.includes(r.exercise.toLowerCase())) {
      const reps = r.reps ?? r.seconds, range = r.from && r.to && r.from !== r.to ? `${r.from} to ${r.to} reps` : null;
      // What the editor has no box for stays in the name, so saving it as text loses nothing you set.
      const extra = [r.perSide ? "each side" : null, range, r.metres ? `${r.metres} m` : null, r.kg && !r.sets && !reps ? `${r.kg} kg` : null, r.together === null ? null : `superset ${r.together + 1}`, r.rest ? `rest ${r.rest} s` : null, r.step ? `add ${r.step} kg at a time` : null].filter(Boolean).join(", "), name = extra ? `${r.exercise} (${extra})` : r.exercise;
      item.text += `${item.text ? "\n" : ""}${lineText({ name, sets: r.sets ?? (reps ? 1 : null), reps, timed: !r.reps && Boolean(r.seconds), kg: r.kg })}`;
    }
    out.set(r.id, item);
  }
  return [...out.values()].map(({ id, name, text }) => ({ id, name, text }));
}

/** A routine's text now says everything its rows did, so they go: otherwise a line you removed would come back. */
export const textReplacesRows = (tx: Pick<typeof db, "delete">, routineId: string) => tx.delete(routineExercises).where(eq(routineExercises.routineId, routineId));
