/**
 * muscles.ts — which muscles an exercise trains, and how hard.
 *
 * The data behind every muscle map. The catalogue names muscles in free text
 * and is not consistent about it: "shoulders", "deltoids", "delts" and "rear
 * deltoids" are one thing; so are "quads" and "quadriceps", "lats" and
 * "latissimus dorsi", "core" and "abdominals". Fifty-odd spellings collapse
 * onto the eighteen muscles a body map can actually draw, via ALIAS.
 *
 * Anything genuinely undrawable — hands, ankles, "cardiovascular system" —
 * maps to null and is DROPPED rather than guessed at. A muscle map that
 * invents a shaded region is worse than one with a gap.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */

/** The muscles a map can shade, head to toe — also the order any list reads in. */
export const MUSCLES = [
  "trapezius",
  "deltoids",
  "chest",
  "upper-back",
  "serratus",
  "biceps",
  "triceps",
  "forearm",
  "abs",
  "obliques",
  "lower-back",
  "gluteal",
  "quadriceps",
  "hamstring",
  "adductors",
  "hip-flexors",
  "calves",
  "tibialis",
] as const;

export type MuscleSlug = (typeof MUSCLES)[number];

/** Weight per muscle. A primary is 1, a secondary SECONDARY_WEIGHT. */
export type MuscleWeights = Partial<Record<MuscleSlug, number>>;

export const MUSCLE_NAME: Record<MuscleSlug, string> = {
  trapezius: "Traps",
  deltoids: "Shoulders",
  chest: "Chest",
  "upper-back": "Upper back",
  serratus: "Serratus",
  biceps: "Biceps",
  triceps: "Triceps",
  forearm: "Forearms",
  abs: "Abs",
  obliques: "Obliques",
  "lower-back": "Lower back",
  gluteal: "Glutes",
  quadriceps: "Quads",
  hamstring: "Hamstrings",
  adductors: "Adductors",
  "hip-flexors": "Hip flexors",
  calves: "Calves",
  tibialis: "Shins",
};

/**
 * Every spelling that occurs in the catalogue's `target_muscle` and
 * `secondary_muscles`. `null` means "real, but not something a body map can
 * draw" — dropped on purpose, never guessed at.
 *
 * A spelling that is missing entirely is a BUG, not a silent drop: it means
 * the catalogue grew a word we haven't seen. muscles.test.ts asserts the whole
 * observed vocabulary is covered, so a dataset refresh fails the test rather
 * than quietly losing volume off the map.
 */
const ALIAS: Record<string, MuscleSlug | null> = {
  // primaries
  abs: "abs",
  pectorals: "chest",
  biceps: "biceps",
  glutes: "gluteal",
  delts: "deltoids",
  triceps: "triceps",
  "upper back": "upper-back",
  lats: "upper-back",
  calves: "calves",
  quads: "quadriceps",
  forearms: "forearm",
  hamstrings: "hamstring",
  spine: "lower-back",
  traps: "trapezius",
  adductors: "adductors",
  abductors: "gluteal",
  "serratus anterior": "serratus",
  "levator scapulae": "trapezius",
  "cardiovascular system": null,

  // secondaries
  shoulders: "deltoids",
  deltoids: "deltoids",
  "rear deltoids": "deltoids",
  "rotator cuff": "deltoids",
  quadriceps: "quadriceps",
  core: "abs",
  abdominals: "abs",
  "lower abs": "abs",
  chest: "chest",
  "upper chest": "chest",
  "hip flexors": "hip-flexors",
  obliques: "obliques",
  "lower back": "lower-back",
  rhomboids: "upper-back",
  trapezius: "trapezius",
  back: "upper-back",
  "latissimus dorsi": "upper-back",
  brachialis: "biceps",
  soleus: "calves",
  shins: "tibialis",
  wrists: "forearm",
  "wrist flexors": "forearm",
  "wrist extensors": "forearm",
  "grip muscles": "forearm",
  groin: "adductors",
  "inner thighs": "adductors",
  ankles: null,
  "ankle stabilizers": null,
  feet: null,
  hands: null,
  sternocleidomastoid: null,
};

/**
 * Fallback for an exercise with no target muscle — a custom one you typed in,
 * or a catalogue row the muscle fields never reached.
 *
 * Weights inside a group sum to 1, so "upper legs" spreads across three
 * muscles rather than counting triple. Cardio maps to nothing: a run is real
 * training, but shading a leg for it would put it in competition with squats
 * on a chart that is about resistance volume.
 */
const BY_BODY_PART: Record<string, MuscleWeights> = {
  chest: { chest: 1 },
  back: { "upper-back": 0.75, "lower-back": 0.25 },
  shoulders: { deltoids: 1 },
  "upper arms": { biceps: 0.5, triceps: 0.5 },
  "lower arms": { forearm: 1 },
  waist: { abs: 0.7, obliques: 0.3 },
  "upper legs": { quadriceps: 0.4, hamstring: 0.35, gluteal: 0.25 },
  "lower legs": { calves: 0.8, tibialis: 0.2 },
  neck: { trapezius: 1 },
  cardio: {},
};

/** How much a supporting muscle counts against a primary. */
export const SECONDARY_WEIGHT = 0.4;

/** Everything `musclesOf` needs. Shape of the relevant `exercises` columns. */
export type ExerciseMuscles = {
  targetMuscle?: string | null;
  secondaryMuscles?: string[] | null;
  bodyPart?: string | null;
};

/** Resolve one free-text name. `undefined` = unknown word, `null` = undrawable. */
export function muscleSlug(name: string): MuscleSlug | null | undefined {
  return ALIAS[name.trim().toLowerCase()];
}

/**
 * The muscle weights for one exercise.
 *
 * Catalogue metadata wins. With no target muscle at all, the body part's
 * spread stands in — which is what makes a hand-written "Sandbag Carry" show
 * up on the map instead of vanishing from it.
 */
export function musclesOf(exercise: ExerciseMuscles): MuscleWeights {
  const weights: MuscleWeights = {};

  const primary = exercise.targetMuscle ? muscleSlug(exercise.targetMuscle) : undefined;
  if (primary) weights[primary] = 1;

  for (const name of exercise.secondaryMuscles ?? []) {
    const slug = muscleSlug(name);
    if (!slug) continue;
    // A muscle that is both primary and secondary keeps the higher weight —
    // it does not earn 1.4 for being listed twice.
    weights[slug] = Math.max(weights[slug] ?? 0, SECONDARY_WEIGHT);
  }

  if (Object.keys(weights).length > 0) return weights;

  // No usable muscle metadata. Fall back to the body part, if it has a spread.
  const fallback = exercise.bodyPart
    ? BY_BODY_PART[exercise.bodyPart.trim().toLowerCase()]
    : undefined;
  return fallback ? { ...fallback } : {};
}

/* ----------------------------------------------------------------- load */

/**
 * Training load per muscle, in EFFECTIVE SETS.
 *
 * Deliberately not kilograms: 100 kg of leg press against 12 kg of lateral
 * raise says nothing about which muscle worked harder. A 4×8 bench press
 * weighs four times a single set, and that is the honest comparison.
 *
 * `muscles` is the exercise's weights — pass the stored snapshot when there is
 * one, so history stays correct after the catalogue changes underneath it.
 */
export type LoadItem = { muscles: MuscleWeights; sets: number };

export function loadOf(items: readonly LoadItem[]): MuscleWeights {
  const load: MuscleWeights = {};
  for (const item of items) {
    if (!item.sets) continue;
    for (const [slug, weight] of Object.entries(item.muscles) as [
      MuscleSlug,
      number,
    ][]) {
      load[slug] = (load[slug] ?? 0) + weight * item.sets;
    }
  }
  return load;
}

/** The muscles with any load, most worked first. */
export function workedMuscles(load: MuscleWeights): MuscleSlug[] {
  return MUSCLES.filter((slug) => (load[slug] ?? 0) > 0).sort((a, b) => load[b]! - load[a]!);
}

/** 1 → "1 set", 6.4 → "6.4 sets". */
export function setsText(sets: number): string {
  const rounded = Math.round(sets * 10) / 10;
  return `${rounded} ${rounded === 1 ? "set" : "sets"}`;
}

/** What a coloured figure shows, in words: "Chest 9 sets, triceps 6 sets". */
export function workedText(load: MuscleWeights): string {
  const text = workedMuscles(load).map((slug) => `${MUSCLE_NAME[slug].toLowerCase()} ${setsText(load[slug]!)}`).join(", ");
  return text ? text[0].toUpperCase() + text.slice(1) : "No muscles worked yet";
}

/** Muscles with no load at all, in head-to-toe order — "what am I neglecting". */
export function untrainedMuscles(load: MuscleWeights): MuscleSlug[] {
  return MUSCLES.filter((slug) => !(load[slug] && load[slug]! > 0));
}

/** An absolute shading rule. The LAST matching rule wins. */
export type LevelRule = { at: number; level: 0 | 1 | 2 | 3 | 4; exclusive?: boolean };

/**
 * Shade buckets 0–4 per muscle.
 *
 * With no `rules`, levels are RELATIVE to the hardest-worked muscle in the
 * same window — which is what a balance map wants, since the question is
 * where the volume went, not how much of it there was. Pass `rules` for an
 * absolute scale, which is what the fatigue map needs so its bands keep a
 * fixed meaning instead of renormalising to whatever is freshest.
 */
export function levelsOf(
  load: MuscleWeights,
  rules?: readonly LevelRule[],
): Record<string, 0 | 1 | 2 | 3 | 4> {
  const levels: Record<string, 0 | 1 | 2 | 3 | 4> = {};

  if (rules) {
    for (const slug of MUSCLES) {
      const value = load[slug] ?? 0;
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      for (const rule of rules) {
        if (rule.exclusive ? value > rule.at : value >= rule.at) level = rule.level;
      }
      levels[slug] = level;
    }
    return levels;
  }

  const max = Math.max(0, ...MUSCLES.map((slug) => load[slug] ?? 0));
  for (const slug of MUSCLES) {
    const value = load[slug] ?? 0;
    levels[slug] =
      max <= 0 || value <= 0
        ? 0
        : (Math.min(4, Math.ceil((value / max) * 4)) as 1 | 2 | 3 | 4);
  }
  return levels;
}
