import { NextResponse } from "next/server";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { exercises, workoutExercises, workouts, workoutSets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { matchExercise } from "@/lib/fitness/import-csv";
import { importSchema } from "@/lib/fitness/shared";
import { musclesOf } from "@/lib/fitness/muscles";
import { newId } from "@/lib/ids";
import { LOCALE } from "@/lib/dates";

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/**
 * Import a training history from another app.
 *
 * Three properties this is written to hold:
 *
 *  1. NOTHING IS OVERWRITTEN. A session already recorded on the same day with
 *     the same name is left exactly as it is and reported as skipped —
 *     re-importing the same file is safe, and is what people actually do when
 *     an import half-works.
 *  2. NOTHING IS DROPPED. An exercise name the catalogue doesn't know becomes
 *     one of your own rather than being silently discarded, so the file that
 *     went in is the history that comes out.
 *  3. NO PRESCRIPTION IS INVENTED. Imported entries carry no `target_json`,
 *     because the export does not say what was being aimed at. That is a legal
 *     state: progression falls back to the current plan for them.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  /*
   * Bound the RAW body before parsing it.
   *
   * Checking the total set count after `safeParse` is too late: zod has
   * already walked every node by then, which is the work the cap exists to
   * avoid. 24 MB is comfortably more than a decade of daily training as JSON.
   */
  const raw = await request.text();
  if (raw.length > 24_000_000) {
    return NextResponse.json(
      { error: "That file is too big to import in one go. Split it by year and try again." },
      { status: 413 },
    );
  }

  const parsed = importSchema.safeParse(
    ((): unknown => {
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    })(),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "That file couldn't be read.", detail: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const input = parsed.data;

  /*
   * The per-field caps multiply: 4,000 sessions × 60 exercises × 100 sets is
   * 24 million rows, and each cap looks reasonable on its own. Bound the total
   * as well, and say what the number is rather than failing opaquely.
   *
   * 200,000 sets is roughly fifteen years of six sessions a week — past that,
   * something is wrong with the file rather than with the lifter.
   */
  const totalSets = input.workouts.reduce(
    (total, workout) =>
      total + workout.exercises.reduce((n, entry) => n + entry.sets.length, 0),
    0,
  );
  if (totalSets > 200_000) {
    return NextResponse.json(
      {
        error: `That file holds ${totalSets.toLocaleString(LOCALE)} sets, which is more than one import can take. Split it by year and try again.`,
      },
      { status: 413 },
    );
  }

  /* ------------------------------------------------------- exercises -- */

  const names = [
    ...new Set(
      input.workouts.flatMap((workout) =>
        workout.exercises.map((entry) => entry.exerciseName),
      ),
    ),
  ];

  // Built-ins and this user's own, never anyone else's.
  const catalogue = await db
    .select({
      id: exercises.id,
      name: exercises.name,
      bodyPart: exercises.bodyPart,
      targetMuscle: exercises.targetMuscle,
      secondaryMuscles: exercises.secondaryMuscles,
    })
    .from(exercises)
    .where(or(isNull(exercises.userId), eq(exercises.userId, user.id))!);

  const idByName = new Map<string, string>();
  const created: (typeof exercises.$inferInsert)[] = [];

  /*
   * Grown as we go, so two spellings of the same unknown lift in ONE file
   * ("Cable Fly" and "Fly Cable", which the word-set match would unify) become
   * one exercise rather than two.
   */
  const matchable = [...catalogue];

  /*
   * One pass over the payload, not one per unknown name. At the accepted
   * ceiling the naive version is names × sessions × exercises callbacks with
   * a fresh array per pair, all on the request thread before any write.
   */
  const cardioByName = new Map<string, boolean>();
  for (const workout of input.workouts) {
    for (const entry of workout.exercises) {
      const allCardio = entry.sets.every(
        (set) => !set.reps && (set.distanceM || set.durationS),
      );
      const seenSoFar = cardioByName.get(entry.exerciseName);
      cardioByName.set(
        entry.exerciseName,
        seenSoFar === undefined ? allCardio : seenSoFar && allCardio,
      );
    }
  }
  /** Every set ever logged under this name had a distance or duration, no reps. */
  const looksLikeCardio = (name: string) => cardioByName.get(name) === true;

  for (const name of names) {
    const matchId = matchExercise(name, matchable);
    if (matchId) {
      idByName.set(name, matchId);
      continue;
    }
    // Unrecognised, so it becomes yours. It behaves like any other exercise
    // from here on; you can correct its muscles later.
    const id = newId();
    idByName.set(name, id);
    created.push({
      id,
      userId: user.id,
      name,
      isCustom: true,
      // Otherwise an imported run opens the logger asking for weight and reps.
      kind: looksLikeCardio(name) ? "cardio" : "strength",
      notes: `Imported from ${input.source === "unknown" ? "a CSV export" : input.source}.`,
    });
    matchable.push({
      id,
      name,
      bodyPart: null,
      targetMuscle: null,
      secondaryMuscles: null,
    });
  }

  /* -------------------------------------------------------- workouts -- */

  const dates = [...new Set(input.workouts.map((workout) => workout.date))];
  const existing = await db
    .select({ date: workouts.date, name: workouts.name })
    .from(workouts)
    .where(and(eq(workouts.userId, user.id), inArray(workouts.date, dates)));

  const taken = new Set(existing.map((row) => `${row.date}|${row.name ?? ""}`));

  const muscleByExercise = new Map(
    catalogue.map((row) => [
      row.id,
      musclesOf({
        targetMuscle: row.targetMuscle,
        secondaryMuscles: asStringArray(row.secondaryMuscles),
        bodyPart: row.bodyPart,
      }),
    ]),
  );

  const workoutRows: (typeof workouts.$inferInsert)[] = [];
  const entryRows: (typeof workoutExercises.$inferInsert)[] = [];
  const setRows: (typeof workoutSets.$inferInsert)[] = [];
  let skipped = 0;
  let importedSets = 0;

  for (const workout of input.workouts) {
    const key = `${workout.date}|${workout.name ?? ""}`;
    if (taken.has(key)) {
      skipped++;
      continue;
    }
    // Two sessions in the same file sharing a day and a title are one session.
    taken.add(key);

    const workoutId = newId();
    workoutRows.push({
      id: workoutId,
      userId: user.id,
      date: workout.date,
      name: workout.name || null,
      /*
       * Imported history is FINISHED history, and `ended_at` is what says so.
       *
       * `/fitness/[id]` renders the live logger for any session without it, so
       * leaving it null opened every imported workout as an editable session
       * with a working Finish button — one that would stamp today's date on it,
       * award XP for a session from 2019, and write personal records dated now
       * for lifts done years ago.
       *
       * Noon on the day is a marker that it is complete, not a claim about
       * when you trained. `started_at` stays null precisely so the UI shows no
       * duration rather than inventing one.
       */
      endedAt: new Date(`${workout.date}T12:00:00Z`),
    });

    workout.exercises.forEach((entry, index) => {
      const exerciseId = idByName.get(entry.exerciseName)!;
      const entryId = newId();
      entryRows.push({
        id: entryId,
        workoutId,
        exerciseId,
        sort: index,
        // No target: the export never said what was being aimed at, and
        // inventing one would let progression judge a session against a
        // number nobody gave it.
        targetJson: null,
        muscleSnapshotJson: muscleByExercise.get(exerciseId) ?? null,
      });

      entry.sets.forEach((set, setIndex) => {
        importedSets++;
        setRows.push({
          id: newId(),
          workoutExerciseId: entryId,
          // Re-indexed from position: the file's own numbering can repeat or
          // skip, and (workout_exercise_id, set_index) is unique.
          setIndex,
          kind: set.kind,
          reps: set.reps ?? null,
          weightKg: set.weightKg ?? null,
          distanceM: set.distanceM ?? null,
          durationS: set.durationS ?? null,
          rpe: set.rpe ?? null,
          // Every one of these apps records RPE, not RIR.
          effortScale: set.rpe == null ? null : "rpe",
          // It happened. An export only contains sets that were performed.
          completed: true,
        });
      });
    });
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < created.length; i += 200) {
      await tx.insert(exercises).values(created.slice(i, i + 200));
    }
    for (let i = 0; i < workoutRows.length; i += 200) {
      await tx.insert(workouts).values(workoutRows.slice(i, i + 200));
    }
    for (let i = 0; i < entryRows.length; i += 200) {
      await tx.insert(workoutExercises).values(entryRows.slice(i, i + 200));
    }
    for (let i = 0; i < setRows.length; i += 500) {
      await tx.insert(workoutSets).values(setRows.slice(i, i + 500));
    }
  });

  return NextResponse.json({
    workouts: workoutRows.length,
    sets: importedSets,
    exercisesCreated: created.length,
    // Only exercises that actually reached a written session. Counting the
    // whole file made a fully-skipped re-import report "40 exercises matched",
    // which reads as though something landed.
    exercisesMatched: new Set(
      entryRows.map((entry) => entry.exerciseId).filter(
        (id) => !created.some((row) => row.id === id),
      ),
    ).size,
    skipped,
  });
}
