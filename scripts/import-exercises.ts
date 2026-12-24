/**
 * Adds the how-to steps to the exercise list, and any exercises added upstream since. Optional: the list itself
 * (names, muscles, equipment) comes with Atlas in src/db/migrations/0038_exercise_list.sql.
 *
 *   npm run db:exercises              # downloads the dataset (~17 MB)
 *   npm run db:exercises -- ex.json   # or reads a local copy
 *
 * Source: hasaneyldrm/exercises-dataset, which redistributes ExerciseDB v1.
 * The METADATA — names, body parts, equipment, muscles, instruction text — is
 * MIT licensed and is all this imports. The images and GIFs in the same
 * dataset are © Gym visual with disputed ownership; Atlas ships none of them
 * and this script deliberately drops `image`, `gif_url` and `media_id` on the
 * floor. See NOTICE.md and docs/opengym-notes.md §5.
 *
 * Three properties, matching scripts/seed.ts:
 *
 *  1. IDEMPOTENT — rows are keyed by `external_id`, and a row is only written
 *     when something about it actually differs. A second run reports
 *     0 inserted, 0 updated. That is the check in the plan.
 *  2. NON-DESTRUCTIVE — a hand-written built-in whose name matches a catalogue
 *     entry is ADOPTED in place (its id is kept, its metadata filled in)
 *     rather than duplicated. The 742 seeded workout sets keep their foreign
 *     keys and gain real muscle data.
 *  3. SCOPED TO BUILT-INS — it never touches a row with a `user_id`. Your own
 *     custom exercises are yours.
 *
 * Connection handling mirrors scripts/migrate.ts: its own `max: 1` client.
 */
import "dotenv/config";

import { readFileSync } from "node:fs";

import { eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as s from "../src/db/schema";
import { newId } from "../src/lib/ids";

const UPSTREAM =
  "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json";

/* ------------------------------------------------------------ the dataset */

type Upstream = {
  id: string;
  name: string;
  body_part: string;
  equipment: string;
  target: string;
  muscle_group?: string;
  secondary_muscles?: string[];
  instruction_steps?: Record<string, string[]>;
  instructions?: Record<string, string> | string;
};

/* ---------------------------------------------------------- normalisation */

/**
 * The catalogue's ten body parts onto Atlas's coarser display grouping, which
 * is what `exercises.muscle_group` has always held and what the library
 * filters on. The raw value is kept separately in `body_part` because the
 * progression increment and the muscle-weight fallback both key off it.
 */
const MUSCLE_GROUP: Record<string, string> = {
  back: "back",
  cardio: "cardio",
  chest: "chest",
  "lower arms": "arms",
  "lower legs": "legs",
  neck: "neck",
  shoulders: "shoulders",
  "upper arms": "arms",
  "upper legs": "legs",
  waist: "core",
};

/**
 * The dataset has no kind field, so this is a heuristic over the name — and
 * it is only a DEFAULT. `exercises.kind` is editable, and a routine entry can
 * override how any exercise is logged via `routine_exercises.mode`, so a
 * wrong guess here costs one tap rather than a migration.
 */
const DURATION_RE =
  /\b(plank|hang|hold|wall sit|l-sit|isometric|bridge hold|dead hang)\b/i;
const MOBILITY_RE = /\b(stretch|mobility|foam roll|roller)\b/i;

function kindOf(ex: Upstream): "strength" | "cardio" | "mobility" | "duration" {
  if (ex.body_part === "cardio") return "cardio";
  if (MOBILITY_RE.test(ex.name)) return "mobility";
  if (DURATION_RE.test(ex.name)) return "duration";
  return "strength";
}

/** Words that stay lowercase inside a name, and ones that are shouted. */
const LOWER = new Set([
  "a", "an", "and", "at", "for", "from", "in", "of", "on", "or", "the", "to",
  "with",
]);
const ACRONYM: Record<string, string> = {
  ez: "EZ",
  bosu: "BOSU",
  skierg: "SkiErg",
  rdl: "RDL",
  usmc: "USMC",
  iso: "Iso",
};

/**
 * The dataset is entirely lowercase ("barbell bench press"), which reads badly
 * next to Atlas's own Title Case rows and — more to the point — would sit in
 * the library as a visible near-duplicate of one. Title-casing is what lets
 * `adopt by name` below find the match.
 */
function titleCase(name: string): string {
  return name
    .split(" ")
    .map((word, i) => {
      const bare = word.toLowerCase();
      if (ACRONYM[bare]) return ACRONYM[bare];
      if (i > 0 && LOWER.has(bare)) return bare;
      // Hyphenated compounds capitalise both halves: "sit-up" → "Sit-Up".
      return bare
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join("-");
    })
    .join(" ");
}

/** Match key for adoption — casing and punctuation shouldn't decide identity. */
const nameKey = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

type Row = {
  externalId: string;
  name: string;
  muscleGroup: string | null;
  bodyPart: string;
  targetMuscle: string;
  secondaryMuscles: string[];
  instructions: string[];
  equipment: string;
  kind: "strength" | "cardio" | "mobility" | "duration";
  bodyweight: boolean;
};

function normalize(ex: Upstream): Row {
  const steps = ex.instruction_steps?.en ?? [];
  // `muscle_group` is inconsistent with `target` in the source — a sit-up
  // targets abs but is grouped under hip flexors — so it is folded in as a
  // supporting muscle rather than treated as primary.
  const secondary = new Set(ex.secondary_muscles ?? []);
  if (ex.muscle_group && ex.muscle_group !== ex.target) {
    secondary.add(ex.muscle_group);
  }

  return {
    externalId: ex.id,
    name: titleCase(ex.name),
    muscleGroup: MUSCLE_GROUP[ex.body_part] ?? null,
    bodyPart: ex.body_part,
    targetMuscle: ex.target,
    secondaryMuscles: [...secondary],
    instructions: steps,
    equipment: ex.equipment,
    kind: kindOf(ex),
    bodyweight: ex.equipment === "body weight",
  };
}

/* -------------------------------------------------------------------- run */

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error(
    "DATABASE_URL is not set. Copy .env.example to .env and start Postgres with `npm run db:up`.",
  );
  process.exit(1);
}

async function load(path: string | undefined): Promise<Upstream[]> {
  if (path) return JSON.parse(readFileSync(path, "utf8")) as Upstream[];
  console.log(`Downloading catalogue from ${UPSTREAM} …`);
  const res = await fetch(UPSTREAM);
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  return (await res.json()) as Upstream[];
}

/** Does the stored row already say exactly this? */
function same(existing: typeof s.exercises.$inferSelect, row: Row): boolean {
  const list = (value: unknown) =>
    JSON.stringify(Array.isArray(value) ? value : []);
  return (
    existing.externalId === row.externalId &&
    existing.name === row.name &&
    existing.muscleGroup === row.muscleGroup &&
    existing.bodyPart === row.bodyPart &&
    existing.targetMuscle === row.targetMuscle &&
    list(existing.secondaryMuscles) === JSON.stringify(row.secondaryMuscles) &&
    list(existing.instructions) === JSON.stringify(row.instructions) &&
    existing.equipment === row.equipment &&
    existing.kind === row.kind &&
    existing.bodyweight === row.bodyweight
  );
}

/**
 * The dataset carries eight groups of same-named entries that differ only in
 * a secondary muscle ("barbell seated calf raise" is both 0088 and 1371).
 * A picker showing the same name twice is worse than losing the variant, and
 * `exercises_builtin_name_uq` will not have it either way — so collapse to the
 * lowest external id, which keeps the choice stable across runs.
 */
function dedupeByName(rows: Row[]): { rows: Row[]; collapsed: number } {
  const kept = new Map<string, Row>();
  let collapsed = 0;
  for (const row of [...rows].sort((a, b) =>
    a.externalId < b.externalId ? -1 : 1,
  )) {
    const key = nameKey(row.name);
    if (kept.has(key)) collapsed++;
    else kept.set(key, row);
  }
  return { rows: [...kept.values()], collapsed };
}

async function main(url: string) {
  const raw = await load(process.argv[2]);
  const { rows, collapsed } = dedupeByName(raw.map(normalize));
  console.log(
    `${raw.length} exercises in the dataset` +
      (collapsed ? `, ${collapsed} same-named variants collapsed` : "") +
      ".",
  );

  const client = postgres(url, { max: 1, onnotice: () => {} });
  const db = drizzle(client, { schema: s, casing: "snake_case" });

  try {
    // Built-ins only. A row with a user_id belongs to someone.
    const existing = await db
      .select()
      .from(s.exercises)
      .where(isNull(s.exercises.userId));

    const byExternal = new Map(
      existing.filter((e) => e.externalId).map((e) => [e.externalId!, e]),
    );
    const byName = new Map(existing.map((e) => [nameKey(e.name), e]));

    const inserts: (typeof s.exercises.$inferInsert)[] = [];
    let updated = 0;
    let adopted = 0;
    let unchanged = 0;

    for (const row of rows) {
      // Prefer the external id; fall back to adopting a hand-written row with
      // the same name so its id — and everything referencing it — survives.
      const match = byExternal.get(row.externalId) ?? byName.get(nameKey(row.name));

      if (!match) {
        inserts.push({ id: newId(), userId: null, isCustom: false, ...row });
        continue;
      }
      if (same(match, row)) {
        unchanged++;
        continue;
      }
      if (!match.externalId) adopted++;
      await db
        .update(s.exercises)
        .set({ ...row, updatedAt: new Date() })
        .where(eq(s.exercises.id, match.id));
      updated++;
    }

    // 1,324 rows × 14 columns is well inside Postgres' 65,535 parameter limit
    // at this chunk size, and jsonb columns make the rows wide.
    for (let i = 0; i < inserts.length; i += 200) {
      await db.insert(s.exercises).values(inserts.slice(i, i + 200));
    }

    console.log(
      [
        `  inserted  ${inserts.length}`,
        `  updated   ${updated}${adopted ? ` (${adopted} hand-written rows adopted)` : ""}`,
        `  unchanged ${unchanged}`,
      ].join("\n"),
    );
  } finally {
    await client.end();
  }
}

main(connectionString).catch((error) => {
  console.error("Exercise import failed:");
  console.error(error);
  process.exit(1);
});
