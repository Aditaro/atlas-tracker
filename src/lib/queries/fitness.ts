import "server-only";

import { asLogged, exerciseFinder, exercisesIn, exerciseWords, mostWorked, musclesIn, setsInText, volumeInText } from "@/lib/fitness/match";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import {
  exercises,
  personalRecords,
  planOverrides,
  routineExercises,
  routineSchedule,
  routines,
  workoutExercises,
  workouts,
  workoutSets,
} from "@/db/schema";
import {
  addDays,
  dayOfWeek,
  eachDay,
  startOfWeek,
  type DateString,
} from "@/lib/dates";
import { estimateSeries, best1RM, type EstimatePoint } from "@/lib/fitness/onerm";
import type { EffortScale } from "@/lib/fitness/effort";
import { loadOf, musclesOf, type MuscleSlug, type MuscleWeights } from "@/lib/fitness/muscles";
import {
  daysSinceTrained,
  fatigueOf,
  strengthOf,
  type StimulusEntry,
} from "@/lib/fitness/recovery";
import { readTarget } from "@/lib/fitness/shared";
import {
  modeForKind,
  type ExerciseKind,
  type LoggedEntry,
  type LoggedSet,
  completedWorkSets,
  volumeOf,
  workSetsOf,
  type ProgressionPolicy,
  type SessionTarget,
  type SetMode,
} from "@/lib/fitness/sets";

/**
 * Everything the Fitness read screens ask for.
 *
 * The rule from src/lib/queries/habits.ts holds here too: ONE query for the
 * children of N parents, never N queries. A workout list page that issues a
 * query per workout is the thing this file exists to avoid.
 *
 * Nothing in here computes. Estimates, verdicts and muscle load all come from
 * src/lib/fitness/*, which is browser-portable — so the same numbers can be
 * produced on the phone from cached data.
 */

/* ------------------------------------------------------------- history */

export type WorkoutSummary = {
  id: string;
  date: DateString;
  name: string;
  routineId: string | null;
  /** Minutes, when the session was actually timed. */
  durationMin: number | null;
  exerciseCount: number;
  setCount: number;
  /** Tonnage: Σ weight × reps over completed work sets. */
  volumeKg: number;
  notes: string | null;
  tags: string[];
};

/**
 * Aggregate once, in SQL. `filter (where …)` is what keeps warm-ups and
 * unticked sets out of the totals without a second pass in JS.
 */
const COMPLETED_WORK = sql`${workoutSets.completed} and ${workoutSets.kind} <> 'warmup'`;

export async function getWorkouts(
  userId: string,
  { limit = 50, tag }: { limit?: number; tag?: string } = {},
): Promise<WorkoutSummary[]> {
  /*
   * `nulls last` is the load-bearing part, not the tiebreak.
   *
   * Imported sessions carry no `started_at`, and Postgres sorts DESC as
   * NULLS FIRST — so a plain `desc(startedAt)` puts every imported session
   * ABOVE the one you actually logged that day. A `created_at` tiebreak does
   * not help: it only orders rows whose `started_at` already compares equal.
   */
  const newest = [desc(workouts.date), sql`${workouts.startedAt} desc nulls last`, desc(workouts.createdAt)];
  // Which ones first, so only those are added up and not every workout ever.
  const shown = db.select({ id: workouts.id }).from(workouts)
    .where(and(eq(workouts.userId, userId), tag ? sql`${tag} = any(${workouts.tags})` : undefined)).orderBy(...newest).limit(limit);
  const rows = await db
    .select({
      id: workouts.id,
      date: workouts.date,
      name: workouts.name,
      notes: workouts.notes,
      tags: workouts.tags,
      routineId: workouts.routineId,
      startedAt: workouts.startedAt,
      endedAt: workouts.endedAt,
      exerciseCount: sql<number>`count(distinct ${workoutExercises.id})::int`,
      setCount: sql<number>`count(${workoutSets.id}) filter (where ${COMPLETED_WORK})::int`,
      volumeKg: sql<number>`coalesce(sum(
        ${workoutSets.weightKg} * ${workoutSets.reps}
      ) filter (where ${COMPLETED_WORK}), 0)::float`,
    })
    .from(workouts)
    .leftJoin(workoutExercises, eq(workoutExercises.workoutId, workouts.id))
    .leftJoin(workoutSets, eq(workoutSets.workoutExerciseId, workoutExercises.id))
    .where(inArray(workouts.id, shown))
    .groupBy(workouts.id)
    .orderBy(...newest);

  return rows.map((row) => ({
    id: row.id,
    date: row.date,
    name: row.name ?? "Workout",
    routineId: row.routineId,
    durationMin:
      row.startedAt && row.endedAt
        ? Math.max(
            1,
            Math.round(
              (row.endedAt.getTime() - row.startedAt.getTime()) / 60000,
            ),
          )
        : null,
    exerciseCount: row.exerciseCount,
    ...(row.exerciseCount ? { setCount: row.setCount, volumeKg: row.volumeKg } : writtenTotals(row.notes)),
    notes: row.notes,
    tags: row.tags,
  }));
}

/** A workout with no exercise rows is its text, so that is what gets added up. */
const writtenTotals = (notes: string | null) => ({ setCount: setsInText(notes ?? ""), volumeKg: volumeInText(notes ?? "") });

type Scope = { workoutId: string } | { since: DateString };
const inScope = (scope?: Scope) => scope && ("workoutId" in scope ? eq(workouts.id, scope.workoutId) : gte(workouts.date, scope.since));

/** Workouts that are only text. One with exercise rows is counted from those, and its text is just a note. */
function getWrittenWorkouts(userId: string, scope?: Scope) {
  return db.select({ notes: sql<string>`${workouts.notes}`, date: workouts.date, at: workouts.startedAt }).from(workouts)
    .where(and(eq(workouts.userId, userId), inScope(scope), sql`${workouts.notes} <> ''`, sql`not exists (select 1 from ${workoutExercises} where ${workoutExercises.workoutId} = ${workouts.id})`))
    .orderBy(asc(workouts.date));
}

/** Your workout tags, most used first. */
export async function getWorkoutTags(userId: string): Promise<string[]> {
  const tag = sql<string>`unnest(${workouts.tags})`;
  const rows = await db.select({ tag, n: sql<number>`count(*)::int` }).from(workouts).where(eq(workouts.userId, userId)).groupBy(sql`1`).orderBy(sql`2 desc, 1`);
  return rows.map((r) => r.tag);
}

/** The written side of one workout. */
export async function getWorkoutNote(userId: string, id: string) {
  const [row] = await db.select({ name: workouts.name, notes: workouts.notes, date: workouts.date, effort: workouts.perceivedEffort, tags: workouts.tags, routineId: workouts.routineId })
    .from(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, userId)));
  if (!row) return null;
  // Its sets are stored one by one, as an import does, so its text is only a note.
  const [set] = await db.select({ id: workoutExercises.id }).from(workoutExercises).where(eq(workoutExercises.workoutId, id)).limit(1);
  return { ...row, logged: Boolean(set) };
}

/**
 * Tonnage per week, oldest first — the trend chart on /fitness.
 *
 * ZERO-FILLED. A week you did not train has to occupy its own column, or three
 * weeks off render as two adjacent bars and the x-axis quietly compresses
 * time — which turns a lay-off into a flat patch that looks like consistency.
 *
 * The window starts on a week BOUNDARY rather than `today − 83 days`, so every
 * bucket covers a full week and the first one is not a partial week masquerading
 * as a light one.
 */
export async function getWeeklyVolume(
  userId: string,
  today: DateString,
  weeks = 12,
): Promise<{ week: DateString; volumeKg: number; workouts: number }[]> {
  const from = addDays(startOfWeek(today, 1), -(weeks - 1) * 7);

  const [written, rows] = await Promise.all([getWrittenWorkouts(userId, { since: from }), db
    .select({
      week: sql<string>`to_char(date_trunc('week', ${workouts.date}), 'YYYY-MM-DD')`,
      volumeKg: sql<number>`coalesce(sum(
        ${workoutSets.weightKg} * ${workoutSets.reps}
      ) filter (where ${COMPLETED_WORK}), 0)::float`,
      workouts: sql<number>`count(distinct ${workouts.id})::int`,
    })
    .from(workouts)
    .leftJoin(workoutExercises, eq(workoutExercises.workoutId, workouts.id))
    .leftJoin(workoutSets, eq(workoutSets.workoutExerciseId, workoutExercises.id))
    .where(and(eq(workouts.userId, userId), gte(workouts.date, from)))
    .groupBy(sql`date_trunc('week', ${workouts.date})`)
    .orderBy(asc(sql`date_trunc('week', ${workouts.date})`))]);

  const byWeek = new Map(rows.map((row) => [row.week, row]));
  for (const w of written) {
    const row = byWeek.get(startOfWeek(w.date, 1));
    if (row) row.volumeKg += volumeInText(w.notes);
  }

  return Array.from({ length: weeks }, (_, index) => {
    const week = addDays(from, index * 7);
    const row = byWeek.get(week);
    return {
      week,
      volumeKg: row?.volumeKg ?? 0,
      workouts: row?.workouts ?? 0,
    };
  });
}

export type PersonalRecordRow = {
  id: string;
  exerciseId: string;
  exerciseName: string;
  kind: "1rm" | "max_weight" | "max_reps" | "max_volume" | "best_pace";
  value: number;
  achievedAt: Date;
};

/** Most recent personal records, newest first. */
export async function getRecentPRs(
  userId: string,
  limit = 6,
): Promise<PersonalRecordRow[]> {
  return db
    .select({
      id: personalRecords.id,
      exerciseId: personalRecords.exerciseId,
      exerciseName: exercises.name,
      kind: personalRecords.kind,
      value: personalRecords.value,
      achievedAt: personalRecords.achievedAt,
    })
    .from(personalRecords)
    .innerJoin(exercises, eq(exercises.id, personalRecords.exerciseId))
    .where(eq(personalRecords.userId, userId))
    .orderBy(desc(personalRecords.achievedAt))
    .limit(limit);
}

/* ------------------------------------------------------------- library */

export type ExerciseRow = {
  id: string;
  name: string;
  muscleGroup: string | null;
  bodyPart: string | null;
  targetMuscle: string | null;
  equipment: string | null;
  kind: ExerciseKind;
  bodyweight: boolean;
  isCustom: boolean;
};

export type ExerciseFilters = {
  search?: string;
  equipment?: string;
  bodyPart?: string;
  limit?: number;
};

/**
 * The catalogue, filtered. Built-ins (`user_id IS NULL`) and this user's own
 * exercises, never anyone else's — customs first, so your own are easy to find
 * among 1,300 others.
 */
export async function getExercises(
  userId: string,
  { search, equipment, bodyPart, limit = 60 }: ExerciseFilters = {},
): Promise<ExerciseRow[]> {
  const scope = or(isNull(exercises.userId), eq(exercises.userId, userId))!;
  const conditions = [scope];
  conditions.push(...namedLike(search));
  if (equipment) conditions.push(eq(exercises.equipment, equipment));
  if (bodyPart) conditions.push(eq(exercises.bodyPart, bodyPart));

  return db
    .select({
      id: exercises.id,
      name: exercises.name,
      muscleGroup: exercises.muscleGroup,
      bodyPart: exercises.bodyPart,
      targetMuscle: exercises.targetMuscle,
      equipment: exercises.equipment,
      kind: exercises.kind,
      bodyweight: exercises.bodyweight,
      isCustom: exercises.isCustom,
    })
    .from(exercises)
    .where(and(...conditions))
    // The plainest name first: "Bench press" before "Band one arm twisting chest press".
    .orderBy(desc(exercises.isCustom), ...(search?.trim() ? [sql`length(${exercises.name})`] : []), asc(exercises.name))
    .limit(limit);
}

/** Every word you typed, in any order, however it is spelled: "db curls" finds "Dumbbell Biceps Curl". */
function namedLike(search: string | undefined) {
  return exerciseWords(search ?? "").map((w) => ilike(exercises.name, `%${w}%`));
}

/** When a workout was. With no time of its own it is midday, but never later than now. */
const happened = (at: Date | null, date: string) => (at ?? new Date(Math.min(Date.now(), Date.parse(`${date}T12:00:00Z`)))).getTime();

/** What a typed name is matched against: the list, and your own exercises. */
export const getExerciseFinder = cache(async (userId: string) => {
  const rows = await db.select({ name: exercises.name, targetMuscle: exercises.targetMuscle, secondaryMuscles: exercises.secondaryMuscles, bodyPart: exercises.bodyPart })
    .from(exercises).where(or(isNull(exercises.userId), eq(exercises.userId, userId)));
  return exerciseFinder(rows.map((r) => ({ ...r, secondaryMuscles: asStringArray(r.secondaryMuscles) })));
});

/** What each workout worked most, whether it was logged set by set or written as text. */
export async function getWorkoutMuscles(userId: string, list: readonly { id: string; notes: string | null }[]): Promise<Map<string, string[]>> {
  if (!list.length) return new Map();
  const rows = await db
    .select({ workoutId: workoutExercises.workoutId, snapshot: workoutExercises.muscleSnapshotJson, targetMuscle: exercises.targetMuscle, secondaryMuscles: exercises.secondaryMuscles, bodyPart: exercises.bodyPart, sets: sql<number>`count(${workoutSets.id}) filter (where ${COMPLETED_WORK})::int` })
    .from(workoutExercises).innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId)).innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId)).leftJoin(workoutSets, eq(workoutSets.workoutExerciseId, workoutExercises.id))
    .where(and(eq(workouts.userId, userId), inArray(workoutExercises.workoutId, list.map((w) => w.id)))).groupBy(workoutExercises.id, exercises.id);
  // The whole list of exercises is only read when a workout has to be matched from its text.
  const find = list.some((w) => w.notes && !rows.some((r) => r.workoutId === w.id)) ? await getExerciseFinder(userId) : null;
  return new Map(list.map((w) => {
    const logged = rows.filter((r) => r.workoutId === w.id);
    return [w.id, logged.length ? mostWorked(loadOf(logged.map((r) => ({ muscles: trained(r.snapshot, r), sets: r.sets })))) : find ? musclesIn(w.notes ?? "", find) : []];
  }));
}

/** The muscles as they were recorded that day, or the list's if nothing was. */
function trained(snapshot: unknown, exercise: { targetMuscle: string | null; secondaryMuscles: unknown; bodyPart: string | null }): MuscleWeights {
  const stored = snapshot as MuscleWeights | null;
  return stored && Object.keys(stored).length ? stored : musclesOf({ ...exercise, secondaryMuscles: asStringArray(exercise.secondaryMuscles) });
}

/**
 * Equipment options present in the CURRENT filter, most common first.
 *
 * Derived from the already-filtered set rather than from the whole catalogue,
 * so every chip on screen has results behind it — a "sled machine" option that
 * returns nothing is worse than no option at all.
 */
export async function getEquipmentOptions(
  userId: string,
  { search, bodyPart }: Omit<ExerciseFilters, "equipment" | "limit"> = {},
): Promise<{ equipment: string; count: number }[]> {
  const scope = or(isNull(exercises.userId), eq(exercises.userId, userId))!;
  const conditions = [scope, sql`${exercises.equipment} is not null`];
  conditions.push(...namedLike(search));
  if (bodyPart) conditions.push(eq(exercises.bodyPart, bodyPart));

  const rows = await db
    .select({
      equipment: exercises.equipment,
      count: sql<number>`count(*)::int`,
    })
    .from(exercises)
    .where(and(...conditions))
    .groupBy(exercises.equipment)
    .orderBy(desc(sql`count(*)`), asc(exercises.equipment));

  return rows
    .filter((row): row is { equipment: string; count: number } => !!row.equipment)
    .slice(0, 12);
}

/** Body parts with at least one exercise, in catalogue order. */
export async function getBodyPartOptions(
  userId: string,
): Promise<{ bodyPart: string; count: number }[]> {
  const scope = or(isNull(exercises.userId), eq(exercises.userId, userId))!;
  const rows = await db
    .select({ bodyPart: exercises.bodyPart, count: sql<number>`count(*)::int` })
    .from(exercises)
    .where(and(scope, sql`${exercises.bodyPart} is not null`))
    .groupBy(exercises.bodyPart)
    .orderBy(asc(exercises.bodyPart));

  return rows.filter((row): row is { bodyPart: string; count: number } => !!row.bodyPart);
}

/* ------------------------------------------------------ exercise detail */

export type ExerciseDetail = {
  exercise: ExerciseRow & {
    secondaryMuscles: string[];
    instructions: string[];
    notes: string | null;
  };
  /** Chronological, oldest first — what onerm and progression both expect. */
  history: LoggedEntry[];
  estimates: EstimatePoint[];
  best: EstimatePoint | null;
  records: PersonalRecordRow[];
  defaultMode: SetMode;
};

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/**
 * The CURRENT best for each kind, not every record ever set.
 *
 * `personal_records` is an append-only log — beating your bench writes a new
 * `max_weight` row beside the old one — so a detail page that renders the raw
 * rows shows thirteen "heaviest" lines, twelve of which have been beaten.
 *
 * Pace is the one where SMALLER is better: seconds per kilometre.
 */
function bestPerKind(rows: PersonalRecordRow[]): PersonalRecordRow[] {
  const best = new Map<string, PersonalRecordRow>();
  for (const row of rows) {
    const held = best.get(row.kind);
    const better =
      !held ||
      (row.kind === "best_pace" ? row.value < held.value : row.value > held.value);
    if (better) best.set(row.kind, row);
  }
  // Stable order, so the list doesn't reshuffle as records fall.
  const order = ["1rm", "max_weight", "max_reps", "max_volume", "best_pace"];
  return order.flatMap((kind) => {
    const row = best.get(kind);
    return row ? [row] : [];
  });
}

/**
 * One exercise plus everything ever logged against it.
 *
 * Two queries, not N: the entries, then all their sets in one `in` — the same
 * shape as getHabits fetching every log at once.
 */
export async function getExerciseDetail(
  userId: string,
  exerciseId: string,
): Promise<ExerciseDetail | null> {
  const [row] = await db
    .select()
    .from(exercises)
    .where(
      and(
        eq(exercises.id, exerciseId),
        or(isNull(exercises.userId), eq(exercises.userId, userId))!,
      ),
    )
    .limit(1);

  if (!row) return null;

  const entryRows = await db
    .select({
      id: workoutExercises.id,
      date: workouts.date,
      targetJson: workoutExercises.targetJson,
    })
    .from(workoutExercises)
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(
      and(eq(workoutExercises.exerciseId, exerciseId), eq(workouts.userId, userId)),
    )
    .orderBy(asc(workouts.date), asc(workouts.startedAt));

  const setRows = entryRows.length
    ? await db
        .select()
        .from(workoutSets)
        .where(
          inArray(
            workoutSets.workoutExerciseId,
            entryRows.map((e) => e.id),
          ),
        )
        .orderBy(asc(workoutSets.setIndex))
    : [];

  const byEntry = new Map<string, LoggedSet[]>();
  for (const set of setRows) {
    const list = byEntry.get(set.workoutExerciseId) ?? [];
    list.push({
      setIndex: set.setIndex,
      kind: set.kind,
      reps: set.reps,
      weightKg: set.weightKg,
      distanceM: set.distanceM,
      durationS: set.durationS,
      completed: set.completed,
    });
    byEntry.set(set.workoutExerciseId, list);
  }

  // From text, only a line that names exactly this exercise. "Press" could be ten of them, and a best must not be a guess.
  const find = exerciseFinder([{ name: row.name, bodyPart: null, targetMuscle: null, secondaryMuscles: [] }]);
  const written = (await getWrittenWorkouts(userId)).flatMap((w): LoggedEntry[] => {
    const sets = asLogged(exercisesIn(w.notes, (name) => find(name, false)));
    return sets.length ? [{ date: w.date, sets, target: { mode: sets.some((s) => s.durationS) ? "time" : "reps" } }] : [];
  });
  const history: LoggedEntry[] = [...written, ...entryRows.map((entry): LoggedEntry => ({
    date: entry.date,
    sets: byEntry.get(entry.id) ?? [],
    target: readTarget(entry.targetJson),
  }))].sort((a, b) => a.date.localeCompare(b.date));

  const recordRows = await db
    .select({
      id: personalRecords.id,
      exerciseId: personalRecords.exerciseId,
      exerciseName: exercises.name,
      kind: personalRecords.kind,
      value: personalRecords.value,
      achievedAt: personalRecords.achievedAt,
    })
    .from(personalRecords)
    .innerJoin(exercises, eq(exercises.id, personalRecords.exerciseId))
    .where(
      and(
        eq(personalRecords.userId, userId),
        eq(personalRecords.exerciseId, exerciseId),
      ),
    )
    .orderBy(desc(personalRecords.achievedAt));

  const records = bestPerKind(recordRows);

  return {
    exercise: {
      id: row.id,
      name: row.name,
      muscleGroup: row.muscleGroup,
      bodyPart: row.bodyPart,
      targetMuscle: row.targetMuscle,
      equipment: row.equipment,
      kind: row.kind,
      bodyweight: row.bodyweight,
      isCustom: row.isCustom,
      secondaryMuscles: asStringArray(row.secondaryMuscles),
      instructions: asStringArray(row.instructions),
      notes: row.notes,
    },
    history,
    estimates: estimateSeries(history),
    best: best1RM(history),
    records,
    /** How this exercise logs by default, when no routine entry overrides it. */
    defaultMode: modeForKind(row.kind),
  };
}

/* ------------------------------------------------------- one workout */

/**
 * A set as the SESSION needs it: the pure `LoggedSet` the libraries read, plus
 * the effort rating, which is a UI concern only — no calculation in
 * src/lib/fitness reads it to decide anything.
 */
export type SessionSet = LoggedSet & {
  effort: number | null;
  effortScale: EffortScale | null;
};

export type WorkoutEntryView = {
  id: string;
  exerciseId: string;
  exerciseName: string;
  mode: SetMode;
  perSide: boolean;
  /** Carries no external load — the logger shows no weight column. */
  bodyweight: boolean;
  supersetGroup: number | null;
  notes: string | null;
  sets: SessionSet[];
  target: SessionTarget | null;
};

export type WorkoutDetail = {
  workout: {
    id: string;
    date: DateString;
    name: string;
    notes: string | null;
    routineId: string | null;
    startedAt: Date | null;
    /** Null while the session is live. Set once it is finished. */
    endedAt: Date | null;
    durationMin: number | null;
    perceivedEffort: number | null;
  };
  entries: WorkoutEntryView[];
  volumeKg: number;
  setCount: number;
};

/**
 * One session, in full. Two queries — the entries, then every set in one
 * `in` — for the same reason the rest of this file batches.
 */
export async function getWorkoutDetail(
  userId: string,
  workoutId: string,
): Promise<WorkoutDetail | null> {
  const [workout] = await db
    .select()
    .from(workouts)
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))
    .limit(1);

  if (!workout) return null;

  const entryRows = await db
    .select({
      id: workoutExercises.id,
      exerciseId: workoutExercises.exerciseId,
      exerciseName: exercises.name,
      exerciseKind: exercises.kind,
      bodyweight: exercises.bodyweight,
      supersetGroup: workoutExercises.supersetGroup,
      targetJson: workoutExercises.targetJson,
      notes: workoutExercises.notes,
    })
    .from(workoutExercises)
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .where(eq(workoutExercises.workoutId, workoutId))
    .orderBy(asc(workoutExercises.sort));

  const setRows = entryRows.length
    ? await db
        .select()
        .from(workoutSets)
        .where(
          inArray(
            workoutSets.workoutExerciseId,
            entryRows.map((entry) => entry.id),
          ),
        )
        .orderBy(asc(workoutSets.setIndex))
    : [];

  const byEntry = new Map<string, SessionSet[]>();
  for (const set of setRows) {
    const list = byEntry.get(set.workoutExerciseId) ?? [];
    list.push({
      setIndex: set.setIndex,
      kind: set.kind,
      reps: set.reps,
      weightKg: set.weightKg,
      distanceM: set.distanceM,
      durationS: set.durationS,
      completed: set.completed,
      effort: set.rpe,
      effortScale: set.effortScale,
    });
    byEntry.set(set.workoutExerciseId, list);
  }

  let volumeKg = 0;
  let setCount = 0;
  const entries: WorkoutEntryView[] = entryRows.map((entry) => {
    const sets = byEntry.get(entry.id) ?? [];
    const target = readTarget(entry.targetJson);
    volumeKg += volumeOf(sets);
    setCount += completedWorkSets(sets);
    return {
      id: entry.id,
      exerciseId: entry.exerciseId,
      exerciseName: entry.exerciseName,
      // A stored target records the mode the session was RUN in; without one,
      // fall back to how the exercise logs by default.
      mode: target?.mode ?? modeForKind(entry.exerciseKind),
      perSide: target?.perSide ?? false,
      bodyweight: entry.bodyweight,
      supersetGroup: entry.supersetGroup,
      notes: entry.notes,
      sets,
      target,
    };
  });

  return {
    workout: {
      id: workout.id,
      date: workout.date,
      name: workout.name ?? "Workout",
      notes: workout.notes,
      routineId: workout.routineId,
      startedAt: workout.startedAt,
      endedAt: workout.endedAt,
      durationMin:
        workout.startedAt && workout.endedAt
          ? Math.max(
              1,
              Math.round(
                (workout.endedAt.getTime() - workout.startedAt.getTime()) / 60000,
              ),
            )
          : null,
      perceivedEffort: workout.perceivedEffort,
    },
    entries,
    ...(entries.length ? { volumeKg, setCount } : writtenTotals(workout.notes)),
  };
}

/* ------------------------------------------------- history, for prefill */

/**
 * Past sessions for several exercises at once, oldest first.
 *
 * What the logger needs to open a session already filled in: `buildSets()`
 * copies last time's sets by position, and `nextPrescription()` reads the
 * whole run to decide the next target. Both want the same rows, so they are
 * fetched once for every exercise in the routine rather than per exercise.
 *
 * `excludeWorkoutId` keeps the session being CREATED out of its own history —
 * without it a re-created session would judge itself.
 */
export async function getExerciseHistories(
  userId: string,
  exerciseIds: readonly string[],
  { excludeWorkoutId }: { excludeWorkoutId?: string } = {},
): Promise<Map<string, LoggedEntry[]>> {
  const byExercise = new Map<string, LoggedEntry[]>();
  if (exerciseIds.length === 0) return byExercise;

  const conditions = [
    eq(workouts.userId, userId),
    inArray(workoutExercises.exerciseId, [...new Set(exerciseIds)]),
  ];
  if (excludeWorkoutId) {
    conditions.push(sql`${workoutExercises.workoutId} <> ${excludeWorkoutId}`);
  }

  const entryRows = await db
    .select({
      id: workoutExercises.id,
      exerciseId: workoutExercises.exerciseId,
      date: workouts.date,
      targetJson: workoutExercises.targetJson,
    })
    .from(workoutExercises)
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(and(...conditions))
    .orderBy(asc(workouts.date), asc(workouts.startedAt));

  if (entryRows.length === 0) return byExercise;

  const setRows = await db
    .select()
    .from(workoutSets)
    .where(
      inArray(
        workoutSets.workoutExerciseId,
        entryRows.map((entry) => entry.id),
      ),
    )
    .orderBy(asc(workoutSets.setIndex));

  const byEntry = new Map<string, LoggedSet[]>();
  for (const set of setRows) {
    const list = byEntry.get(set.workoutExerciseId) ?? [];
    list.push({
      setIndex: set.setIndex,
      kind: set.kind,
      reps: set.reps,
      weightKg: set.weightKg,
      distanceM: set.distanceM,
      durationS: set.durationS,
      completed: set.completed,
    });
    byEntry.set(set.workoutExerciseId, list);
  }

  for (const entry of entryRows) {
    const list = byExercise.get(entry.exerciseId) ?? [];
    list.push({
      date: entry.date,
      sets: byEntry.get(entry.id) ?? [],
      target: readTarget(entry.targetJson),
    });
    byExercise.set(entry.exerciseId, list);
  }

  return byExercise;
}

/** The completed WORK sets of the most recent session — what prefill copies. */
export function lastCompletedSets(history: readonly LoggedEntry[]): LoggedSet[] {
  for (let i = history.length - 1; i >= 0; i--) {
    const done = workSetsOf(history[i].sets).filter((set) => set.completed);
    if (done.length > 0) return done;
  }
  return [];
}

/* ------------------------------------------------------------- routines */

export type RoutineEntryPlan = {
  exerciseId: string;
  exerciseName: string;
  exerciseKind: ExerciseKind;
  bodyPart: string | null;
  targetMuscle: string | null;
  secondaryMuscles: string[];
  sort: number;
  supersetGroup: number | null;
  restSeconds: number | null;
  notes: string | null;
  /** The routine entry expressed as a target, before progression touches it. */
  target: SessionTarget;
  /** Entry override; null means inherit the routine's default. */
  policy: ProgressionPolicy | null;
};

export type RoutinePlan = {
  id: string;
  name: string;
  notes: string | null;
  progressionPolicy: ProgressionPolicy;
  entries: RoutineEntryPlan[];
};

/** A routine and its entries, shaped for building a session out of. */
export async function getRoutinePlan(
  userId: string,
  routineId: string,
): Promise<RoutinePlan | null> {
  const [routine] = await db
    .select()
    .from(routines)
    .where(and(eq(routines.id, routineId), eq(routines.userId, userId)))
    .limit(1);

  if (!routine) return null;

  const rows = await db
    .select({
      exerciseId: routineExercises.exerciseId,
      exerciseName: exercises.name,
      exerciseKind: exercises.kind,
      bodyPart: exercises.bodyPart,
      targetMuscle: exercises.targetMuscle,
      secondaryMuscles: exercises.secondaryMuscles,
      sort: routineExercises.sort,
      mode: routineExercises.mode,
      targetSets: routineExercises.targetSets,
      targetReps: routineExercises.targetReps,
      targetWeightKg: routineExercises.targetWeightKg,
      targetDurationS: routineExercises.targetDurationS,
      targetDistanceM: routineExercises.targetDistanceM,
      perSide: routineExercises.perSide,
      supersetGroup: routineExercises.supersetGroup,
      policy: routineExercises.progressionPolicy,
      incrementKg: routineExercises.incrementKg,
      repsMin: routineExercises.repsMin,
      repsMax: routineExercises.repsMax,
      restSeconds: routineExercises.restSeconds,
      notes: routineExercises.notes,
    })
    .from(routineExercises)
    .innerJoin(exercises, eq(exercises.id, routineExercises.exerciseId))
    .where(eq(routineExercises.routineId, routineId))
    .orderBy(asc(routineExercises.sort));

  return {
    id: routine.id,
    name: routine.name,
    notes: routine.notes,
    progressionPolicy: routine.progressionPolicy,
    entries: rows.map((row) => ({
      exerciseId: row.exerciseId,
      exerciseName: row.exerciseName,
      exerciseKind: row.exerciseKind,
      bodyPart: row.bodyPart,
      targetMuscle: row.targetMuscle,
      secondaryMuscles: asStringArray(row.secondaryMuscles),
      sort: row.sort,
      supersetGroup: row.supersetGroup,
      restSeconds: row.restSeconds,
      notes: row.notes,
      policy: row.policy,
      target: {
        // An entry may override how it logs; otherwise the exercise's kind
        // decides. See setModeEnum in the schema.
        mode: row.mode ?? modeForKind(row.exerciseKind),
        sets: row.targetSets ?? undefined,
        reps: row.targetReps ?? undefined,
        weightKg: row.targetWeightKg ?? undefined,
        durationS: row.targetDurationS ?? undefined,
        distanceM: row.targetDistanceM ?? undefined,
        perSide: row.perSide,
        repsMin: row.repsMin ?? undefined,
        repsMax: row.repsMax ?? undefined,
        incrementKg: row.incrementKg ?? undefined,
      },
    })),
  };
}

export type RoutineSummary = {
  id: string;
  name: string;
  notes: string | null;
  exerciseCount: number;
  /** Weekdays this routine is scheduled on. 0 = Sunday. */
  weekdays: number[];
};

/** Every active routine, with its exercise count and scheduled weekdays. */
export async function getRoutines(userId: string): Promise<RoutineSummary[]> {
  const rows = await db
    .select({
      id: routines.id,
      name: routines.name,
      notes: routines.notes,
      // Written as text, it is a line each; older ones have rows.
      exerciseCount: sql<number>`coalesce(nullif(cardinality(array_remove(string_to_array(${routines.notes}, chr(10)), '')), 0), count(${routineExercises.id}))::int`,
    })
    .from(routines)
    .leftJoin(routineExercises, eq(routineExercises.routineId, routines.id))
    .where(and(eq(routines.userId, userId), eq(routines.archived, false)))
    .groupBy(routines.id)
    .orderBy(asc(routines.sort), asc(routines.name));

  const schedule = await db
    .select({ weekday: routineSchedule.weekday, routineId: routineSchedule.routineId })
    .from(routineSchedule)
    .where(eq(routineSchedule.userId, userId));

  const byRoutine = new Map<string, number[]>();
  for (const row of schedule) {
    byRoutine.set(row.routineId, [
      ...(byRoutine.get(row.routineId) ?? []),
      row.weekday,
    ]);
  }

  return rows.map((row) => ({
    ...row,
    weekdays: (byRoutine.get(row.id) ?? []).sort((a, b) => a - b),
  }));
}

/* ---------------------------------------------------------- weekly plan */

export type PlannedDay = {
  date: DateString;
  weekday: number;
  routineId: string | null;
  routineName: string | null;
  /** A `plan_overrides` row moved or rested this specific day. */
  overridden: boolean;
  /** An override with no routine — deliberately a rest day, not "unplanned". */
  rest: boolean;
  /** A workout was actually logged. Plan and actual are different things. */
  logged: boolean;
  isToday: boolean;
  isPast: boolean;
};

/**
 * This week: what was planned, and what actually happened.
 *
 * Both, on one axis, because a plan you never compare against what you did is
 * just a wish. The screen draws it in the spine's grammar — solid where a
 * session was logged, outlined where one is still planned — so a day that has
 * not happened yet reads as hollow, exactly as it does on Today.
 */
export async function getWeekPlan(
  userId: string,
  today: DateString,
  weekStartsOn = 1,
): Promise<PlannedDay[]> {
  const from = startOfWeek(today, weekStartsOn);
  const days = eachDay(from, addDays(from, 6));

  const [schedule, overrides, logged, routineRows] = await Promise.all([
    db
      .select({ weekday: routineSchedule.weekday, routineId: routineSchedule.routineId })
      .from(routineSchedule)
      .where(eq(routineSchedule.userId, userId)),
    db
      .select({ date: planOverrides.date, routineId: planOverrides.routineId })
      .from(planOverrides)
      .where(
        and(
          eq(planOverrides.userId, userId),
          gte(planOverrides.date, from),
          sql`${planOverrides.date} <= ${addDays(from, 6)}`,
        ),
      ),
    db
      .select({ date: workouts.date })
      .from(workouts)
      .where(
        and(
          eq(workouts.userId, userId),
          gte(workouts.date, from),
          sql`${workouts.date} <= ${addDays(from, 6)}`,
        ),
      ),
    db
      .select({ id: routines.id, name: routines.name })
      .from(routines)
      .where(eq(routines.userId, userId)),
  ]);

  const byWeekday = new Map(schedule.map((row) => [row.weekday, row.routineId]));
  const byDate = new Map(overrides.map((row) => [row.date, row.routineId]));
  const names = new Map(routineRows.map((row) => [row.id, row.name]));
  const loggedDates = new Set(logged.map((row) => row.date));

  return days.map((date) => {
    const overridden = byDate.has(date);
    const routineId = overridden
      ? (byDate.get(date) ?? null)
      : (byWeekday.get(dayOfWeek(date)) ?? null);

    return {
      date,
      weekday: dayOfWeek(date),
      routineId,
      routineName: routineId ? (names.get(routineId) ?? null) : null,
      overridden,
      rest: overridden && routineId === null,
      logged: loggedDates.has(date),
      isToday: date === today,
      isPast: date < today,
    };
  });
}

/* ----------------------------------------------------------- muscle map */

export type MuscleReadings = {
  /** Effective sets per muscle over the window — where the work went. */
  balance: MuscleWeights;
  /** 0–1 per muscle, decaying — what is still recovering. */
  fatigue: MuscleWeights;
  /** 0.5–1 per muscle — how much of the strength is retained. */
  strength: MuscleWeights;
  /** Whole days since each muscle was last worked. Absent = never. */
  daysSince: Partial<Record<MuscleSlug, number>>;
  /** Sessions the readings were built from, for an honest empty state. */
  sessions: number;
  windowDays: number;
};

/**
 * Everything the muscle map reads, from one scan of the history.
 *
 * Muscle weights come from `workout_exercises.muscle_snapshot_json` where a
 * session recorded one, falling back to the catalogue. That ordering matters:
 * the snapshot is what the exercise WAS when you did it, so a catalogue
 * correction — or deleting a custom exercise — cannot rewrite what a past
 * session trained.
 *
 * The window is long because the three readings want different spans, and the
 * longest one sets it. Fatigue is spent within a week and `FATIGUE_SCAN_MS`
 * bounds it anyway; balance asks about a month. Retained strength is the
 * demanding one: a muscle last trained 200 days ago is exactly what that
 * reading is FOR, and a shorter scan would return it as absent — making
 * "let slide the longest" indistinguishable from "never trained", which is
 * the one distinction recovery.ts goes out of its way to keep.
 */
export async function getMuscleReadings(
  userId: string,
  today: DateString,
  {
    windowDays = 730,
    balanceDays = 30,
  }: { windowDays?: number; balanceDays?: number } = {},
): Promise<MuscleReadings> {
  const now = Date.now();

  const entryRows = await db
    .select({
      id: workoutExercises.id,
      at: workouts.startedAt,
      date: workouts.date,
      snapshot: workoutExercises.muscleSnapshotJson,
      targetMuscle: exercises.targetMuscle,
      secondaryMuscles: exercises.secondaryMuscles,
      bodyPart: exercises.bodyPart,
    })
    .from(workoutExercises)
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .where(
      // Filtered on the DAY column, not on `started_at`: the day is what a
      // workout is filed under, it is indexed, and a raw Date bound into a
      // `sql` template does not survive the driver.
      and(
        eq(workouts.userId, userId),
        gte(workouts.date, addDays(today, -windowDays)),
      ),
    );

  // Workouts written as text count too, for the exercises that can be recognised in them.
  const texts = await getWrittenWorkouts(userId, { since: addDays(today, -windowDays) });
  const find = texts.length ? await getExerciseFinder(userId) : null;
  const written = texts.flatMap((w) => exercisesIn(w.notes, find!).map((t) => ({
    date: w.date,
    at: happened(w.at, w.date),
    muscles: musclesOf(t.exercise),
    sets: asLogged([t]),
  })));

  if (entryRows.length === 0 && written.length === 0) {
    return {
      balance: {},
      fatigue: {},
      strength: {},
      daysSince: {},
      sessions: 0,
      windowDays,
    };
  }

  const setRows = entryRows.length ? await db
    .select()
    .from(workoutSets)
    .where(
      inArray(
        workoutSets.workoutExerciseId,
        entryRows.map((entry) => entry.id),
      ),
    ) : [];

  const byEntry = new Map<string, LoggedSet[]>();
  for (const set of setRows) {
    const list = byEntry.get(set.workoutExerciseId) ?? [];
    list.push({
      setIndex: set.setIndex,
      kind: set.kind,
      reps: set.reps,
      weightKg: set.weightKg,
      distanceM: set.distanceM,
      durationS: set.durationS,
      completed: set.completed,
    });
    byEntry.set(set.workoutExerciseId, list);
  }

  const entries: StimulusEntry[] = [...written, ...entryRows.map((entry) => {
    return {
      // `date` is the day it counts for; `startedAt` is when it happened. The
      // decay curves want the instant, with the day as a fallback for rows
      // that never recorded one.
      at: happened(entry.at, entry.date),
      muscles: trained(entry.snapshot, entry),
      sets: byEntry.get(entry.id) ?? [],
    };
  })];

  const balanceSince = now - balanceDays * 24 * 60 * 60 * 1000;

  return {
    balance: loadOf(
      entries
        .filter((entry) => entry.at >= balanceSince)
        .map((entry) => ({
          muscles: entry.muscles,
          sets: completedWorkSets(entry.sets),
        })),
    ),
    fatigue: fatigueOf(entries, now),
    strength: strengthOf(entries, now),
    daysSince: daysSinceTrained(entries, now),
    sessions: new Set([...entryRows, ...written].map((entry) => entry.date)).size,
    windowDays,
  };
}

/**
 * Sets per muscle in one workout, or in everything since a day. Counted as the muscle map counts them: a set of each
 * exercise's own muscle is one, a muscle that only helps gets SECONDARY_WEIGHT of it.
 */
export async function getMuscleSets(userId: string, scope: Scope): Promise<MuscleWeights> {
  const [logged, texts] = await Promise.all([
    db.select({ snapshot: workoutExercises.muscleSnapshotJson, targetMuscle: exercises.targetMuscle, secondaryMuscles: exercises.secondaryMuscles, bodyPart: exercises.bodyPart, sets: sql<number>`count(${workoutSets.id}) filter (where ${COMPLETED_WORK})::int` })
      .from(workoutExercises).innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId)).innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId)).leftJoin(workoutSets, eq(workoutSets.workoutExerciseId, workoutExercises.id))
      .where(and(eq(workouts.userId, userId), inScope(scope))).groupBy(workoutExercises.id, exercises.id),
    getWrittenWorkouts(userId, scope),
  ]);
  const find = texts.length ? await getExerciseFinder(userId) : null;
  return loadOf([
    ...logged.map((r) => ({ muscles: trained(r.snapshot, r), sets: r.sets })),
    ...texts.flatMap((w) => exercisesIn(w.notes, find!).map((t) => ({ muscles: musclesOf(t.exercise), sets: t.sets }))),
  ]);
}
