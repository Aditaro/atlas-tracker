/**
 * fitness.ts — Hevy-grade workout logging.
 *
 * Shape mirrors Hevy: sets group under an exercise WITHIN a workout, so
 * `workout_sets → workout_exercises → workouts`. Cardio uses
 * distance/duration on the same set row, which is why one `workout_sets`
 * table covers lifting and running both.
 *
 * Weights are `numeric(8,3)` kg — this is a measurement, not money, so the
 * integer-minor-units rule does not apply. Distances are integer metres and
 * durations integer seconds because those are naturally whole.
 *
 * The prescription side of this file (policies, targets, modes) follows one
 * rule, taken from openGym and written up in docs/opengym-notes.md:
 *
 *   The log is what happened; the next prescription is DERIVED from it every
 *   time it is needed.
 *
 * So there is no `sessions_since_deload`, no `current_target_weight`, no
 * stored streak of hits. src/lib/fitness/progression.ts recomputes from
 * history, which is what lets you fix a mistyped set and get the right next
 * target immediately. The one thing that IS stored is
 * `workout_exercises.target_json` — see the comment there.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, updatedAt, users } from "./shared";

/* ------------------------------------------------------------------ enums */

export const exerciseKindEnum = pgEnum("exercise_kind", [
  "strength",
  "cardio",
  "mobility",
  "duration",
]);

export const setKindEnum = pgEnum("set_kind", [
  "normal",
  "warmup",
  "drop",
  "failure",
]);

export const personalRecordKindEnum = pgEnum("personal_record_kind", [
  "1rm",
  "max_weight",
  "max_reps",
  "max_volume",
  "best_pace",
]);

/**
 * How an entry is logged, which decides which columns on `workout_sets` are
 * the real ones:
 *   reps   — weight × reps            (weight_kg, reps)
 *   time   — a held duration          (duration_s, optionally weight_kg)
 *   cardio — duration + distance      (duration_s, distance_m)
 *
 * This lives per ROUTINE ENTRY rather than only on the exercise because
 * `exercises.kind` is one level too coarse: a plank filed as `strength` still
 * has to be loggable by time, and a farmer's carry is neither cardio nor a
 * rep count.
 */
export const setModeEnum = pgEnum("set_mode", ["reps", "time", "cardio"]);

/**
 * Which rule decides the next target. Set per routine, overridable per
 * exercise. Implemented in src/lib/fitness/progression.ts — the enum is only
 * the name of the rule, never its state.
 */
export const progressionPolicyEnum = pgEnum("progression_policy", [
  "off",
  "linear",
  "greyskull",
  "double",
  "time",
]);

/**
 * The scale a set's effort rating was logged in. RIR (reps in reserve) and
 * RPE are the same judgement on inverted scales: rpe = 10 - rir.
 *
 * A set keeps the scale it was logged with, forever — switching the setting
 * changes what NEW sets ask for and rewrites nothing. Aggregation happens in
 * RIR because RIR has a real zero (a set taken to failure) where RPE's floor
 * of 6 is only a convention about which sets are worth rating.
 */
export const effortScaleEnum = pgEnum("effort_scale", ["rir", "rpe"]);

/* ----------------------------------------------------------------- tables */

export const exercises = pgTable(
  "exercises",
  {
    id: pk(),
    /** Null for the built-in catalogue; set for user-created exercises. */
    userId: uuid().references(() => users.id, { onDelete: "cascade" }),
    /**
     * Stable id from the imported catalogue (ExerciseDB v1 via
     * hasaneyldrm/exercises-dataset — MIT metadata, see NOTICE.md). Null for
     * anything hand-written. This is what makes re-running
     * `scripts/import-exercises.ts` idempotent.
     */
    externalId: text(),
    name: text().notNull(),
    /** Atlas's coarse display/filter grouping: "chest", "legs", "cardio". */
    muscleGroup: text(),
    /**
     * The catalogue's own coarse axis ("upper legs", "waist", "lower arms").
     * Kept as a second vocabulary on purpose: it drives the default load
     * increment (lower-body lifts take the bigger jump) and the muscle-weight
     * fallback for exercises with no target muscle of their own.
     */
    bodyPart: text(),
    /** Primary muscle, in the catalogue's vocabulary ("pectorals", "lats"). */
    targetMuscle: text(),
    /** string[] — supporting muscles, same vocabulary as `targetMuscle`. */
    secondaryMuscles: jsonb(),
    /** string[] — ordered how-to steps. English only; we ship no media. */
    instructions: jsonb(),
    equipment: text(),
    kind: exerciseKindEnum().notNull().default("strength"),
    /**
     * Carries no external load by default, so the logger shows no weight
     * column. Only a DEFAULT: a dip done with a belt overrides it on the
     * routine entry, and progression keys off the LOGGED weight being zero
     * rather than off this flag.
     */
    bodyweight: boolean().notNull().default(false),
    isCustom: boolean().notNull().default(false),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("exercises_user_idx").on(t.userId),
    index("exercises_kind_idx").on(t.kind),
    index("exercises_muscle_group_idx").on(t.muscleGroup),
    index("exercises_body_part_idx").on(t.bodyPart),
    /**
     * NOTE: this does NOT constrain the built-in catalogue. Postgres treats
     * NULLs as distinct, and built-ins carry `user_id IS NULL`, so this index
     * would happily accept the whole catalogue twice — and
     * `onConflictDoNothing` would never fire. That is what
     * `exercises_builtin_name_uq` below is for.
     */
    uniqueIndex("exercises_user_name_uq").on(t.userId, t.name),
    /** The real guard for the shared catalogue. */
    uniqueIndex("exercises_builtin_name_uq")
      .on(t.name)
      .where(sql`${t.userId} is null`),
    uniqueIndex("exercises_external_id_uq").on(t.externalId),
  ],
);

export const routines = pgTable(
  "routines",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    notes: text(),
    folder: text(),
    /** Default rule for every entry; an entry may override it. */
    progressionPolicy: progressionPolicyEnum().notNull().default("linear"),
    archived: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("routines_user_idx").on(t.userId),
    index("routines_folder_idx").on(t.userId, t.folder),
  ],
);

export const routineExercises = pgTable(
  "routine_exercises",
  {
    id: pk(),
    routineId: uuid()
      .notNull()
      .references(() => routines.id, { onDelete: "cascade" }),
    exerciseId: uuid()
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    sort: integer().notNull().default(0),
    /** Null = derive from `exercises.kind`. See `setModeEnum`. */
    mode: setModeEnum(),
    targetSets: integer(),
    targetReps: integer(),
    targetWeightKg: numeric({ precision: 8, scale: 3, mode: "number" }),
    /** For `time` mode: how long each set is held. */
    targetDurationS: integer(),
    /** For `cardio` mode. */
    targetDistanceM: integer(),
    /**
     * Lunges, single-arm rows. Reps are logged as the TOTAL; the UI shows the
     * split and the target steps in twos so it never lands on a number one
     * side can't have.
     */
    perSide: boolean().notNull().default(false),
    /**
     * Entries sharing a value are worked back-to-back with one rest at the end
     * of each round. Null = not in a superset. A group left with one member
     * dissolves itself.
     */
    supersetGroup: integer(),
    /** Overrides `routines.progression_policy`. Null = inherit. */
    progressionPolicy: progressionPolicyEnum(),
    /** Load step for this exercise. Null = derive from `bodyPart`. */
    incrementKg: numeric({ precision: 8, scale: 3, mode: "number" }),
    /** Rep range for `double` progression, and the ceiling for bodyweight work. */
    repsMin: integer(),
    repsMax: integer(),
    /** Drives the client-side rest timer. */
    restSeconds: integer(),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("routine_exercises_routine_idx").on(t.routineId),
    index("routine_exercises_exercise_idx").on(t.exerciseId),
    uniqueIndex("routine_exercises_routine_sort_uq").on(t.routineId, t.sort),
  ],
);

/**
 * The weekly plan: which routine each weekday runs. 0 = Sunday, matching
 * `dayOfWeek()` in src/lib/dates.ts and the habit schedule convention.
 */
export const routineSchedule = pgTable(
  "routine_schedule",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    weekday: integer().notNull(),
    routineId: uuid()
      .notNull()
      .references(() => routines.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("routine_schedule_user_weekday_uq").on(t.userId, t.weekday),
    index("routine_schedule_routine_idx").on(t.routineId),
  ],
);

/**
 * A one-off change to a single date without touching the weekly plan — sick,
 * missed a session, fewer gym days this week.
 *
 * A row with `routine_id IS NULL` means REST. That is the whole reason this is
 * a table of overrides rather than a nullable column on the plan: "no routine
 * today" and "no override today" are different answers, and only a row can
 * tell them apart.
 */
export const planOverrides = pgTable(
  "plan_overrides",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    routineId: uuid().references(() => routines.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("plan_overrides_user_date_uq").on(t.userId, t.date),
    index("plan_overrides_routine_idx").on(t.routineId),
  ],
);

export const workouts = pgTable(
  "workouts",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Kept if the workout was started from a routine; routine may be deleted. */
    routineId: uuid().references(() => routines.id, { onDelete: "set null" }),
    /** The calendar day it counts for — the axis calendar_items unions on. */
    date: date({ mode: "string" }).notNull(),
    startedAt: timestamp({ withTimezone: true }),
    endedAt: timestamp({ withTimezone: true }),
    name: text(),
    notes: text(),
    /** RPE-style 1–10 session rating. */
    perceivedEffort: integer(),
    tags: text().array().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("workouts_user_date_idx").on(t.userId, t.date),
    index("workouts_date_idx").on(t.date),
    index("workouts_started_at_idx").on(t.startedAt),
    index("workouts_routine_idx").on(t.routineId),
  ],
);

export const workoutExercises = pgTable(
  "workout_exercises",
  {
    id: pk(),
    workoutId: uuid()
      .notNull()
      .references(() => workouts.id, { onDelete: "cascade" }),
    exerciseId: uuid()
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    sort: integer().notNull().default(0),
    /**
     * What was PRESCRIBED when this session ran — shape `SessionTarget` from
     * src/lib/fitness/sets.ts.
     *
     * The one piece of derived-looking state that must be stored, because it
     * is not derivable: progression judges a past session against the target
     * it was given, not against whatever the routine says today. Without it,
     * editing a routine retroactively rewrites history's verdict and a plan
     * change reads as a month of missed sessions.
     *
     * Null for freestyle sessions and for anything imported, which is a legal
     * state — src/lib/fitness/progression.ts falls back to the exercise's
     * current plan for those.
     */
    targetJson: jsonb(),
    /** Mirrors `routine_exercises.superset_group` for the session as run. */
    supersetGroup: integer(),
    /** The working weight confirmed for this exercise, if the user set one. */
    topWeightKg: numeric({ precision: 8, scale: 3, mode: "number" }),
    /**
     * Muscle weights as they were at log time, so a custom exercise that is
     * later deleted still contributes correctly to the muscle map. Shape is
     * `Record<MuscleSlug, number>`.
     */
    muscleSnapshotJson: jsonb(),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("workout_exercises_workout_idx").on(t.workoutId),
    index("workout_exercises_exercise_idx").on(t.exerciseId),
    uniqueIndex("workout_exercises_workout_sort_uq").on(t.workoutId, t.sort),
  ],
);

export const workoutSets = pgTable(
  "workout_sets",
  {
    id: pk(),
    workoutExerciseId: uuid()
      .notNull()
      .references(() => workoutExercises.id, { onDelete: "cascade" }),
    setIndex: integer().notNull(),
    /**
     * `warmup` is not decoration: a warm-up row is excluded from estimated
     * 1RM, from the progression verdict and from the fatigue map, while still
     * being a row you tick during the session.
     */
    kind: setKindEnum().notNull().default("normal"),
    reps: integer(),
    weightKg: numeric({ precision: 8, scale: 3, mode: "number" }),
    distanceM: integer(),
    durationS: integer(),
    /**
     * The effort rating, in whichever scale `effortScale` names.
     *
     * Legacy read: `effort_scale IS NULL AND rpe IS NOT NULL` means RPE — that
     * is what every row written before the scale existed is.
     */
    rpe: numeric({ precision: 3, scale: 1, mode: "number" }),
    effortScale: effortScaleEnum(),
    completed: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("workout_sets_workout_exercise_idx").on(t.workoutExerciseId),
    uniqueIndex("workout_sets_exercise_index_uq").on(
      t.workoutExerciseId,
      t.setIndex,
    ),
  ],
);

/** Detected on workout save; recomputable from workout_sets at any time. */
export const personalRecords = pgTable(
  "personal_records",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    exerciseId: uuid()
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    kind: personalRecordKindEnum().notNull(),
    value: numeric({ precision: 12, scale: 3, mode: "number" }).notNull(),
    achievedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    workoutSetId: uuid().references(() => workoutSets.id, {
      onDelete: "cascade",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index("personal_records_user_idx").on(t.userId),
    index("personal_records_exercise_kind_idx").on(t.exerciseId, t.kind),
    index("personal_records_achieved_at_idx").on(t.achievedAt),
    index("personal_records_set_idx").on(t.workoutSetId),
  ],
);
