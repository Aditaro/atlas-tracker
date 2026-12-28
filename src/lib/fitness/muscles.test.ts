import { describe, expect, it } from "vitest";

import {
  levelsOf,
  loadOf,
  muscleSlug,
  MUSCLE_NAME,
  MUSCLES,
  musclesOf,
  SECONDARY_WEIGHT,
  untrainedMuscles,
  workedText,
} from "./muscles";

/**
 * Every spelling present in the imported catalogue's `target_muscle` and
 * `secondary_muscles`, as of the 1,324-exercise ExerciseDB v1 import.
 *
 * Hard-coded rather than read from the database so this test stays portable —
 * and so a dataset refresh that introduces a new word FAILS here instead of
 * silently dropping that exercise's volume off the muscle map.
 *
 * Regenerate with:
 *   select target_muscle from exercises union
 *   select jsonb_array_elements_text(secondary_muscles) from exercises;
 */
const CATALOGUE_VOCABULARY = [
  // targets
  "abs", "pectorals", "biceps", "glutes", "delts", "triceps", "upper back",
  "lats", "calves", "quads", "forearms", "cardiovascular system", "hamstrings",
  "spine", "traps", "adductors", "abductors", "serratus anterior",
  "levator scapulae",
  // secondaries
  "shoulders", "quadriceps", "core", "chest", "hip flexors", "obliques",
  "lower back", "rhomboids", "trapezius", "deltoids", "rear deltoids",
  "brachialis", "ankles", "back", "feet", "rotator cuff", "latissimus dorsi",
  "ankle stabilizers", "soleus", "upper chest", "wrists", "hands",
  "wrist extensors", "wrist flexors", "sternocleidomastoid", "abdominals",
  "lower abs", "inner thighs", "groin", "shins", "grip muscles",
];

describe("the alias table", () => {
  it("has an answer for every muscle name the catalogue uses", () => {
    const unknown = CATALOGUE_VOCABULARY.filter(
      (name) => muscleSlug(name) === undefined,
    );
    expect(unknown).toEqual([]);
  });

  it("drops the undrawable ones deliberately rather than guessing", () => {
    for (const name of [
      "cardiovascular system",
      "hands",
      "feet",
      "ankles",
      "ankle stabilizers",
      "sternocleidomastoid",
    ]) {
      expect(muscleSlug(name)).toBeNull();
    }
  });

  it("collapses the synonyms onto one slug", () => {
    for (const name of ["shoulders", "delts", "deltoids", "rear deltoids", "rotator cuff"]) {
      expect(muscleSlug(name)).toBe("deltoids");
    }
    for (const name of ["lats", "latissimus dorsi", "upper back", "rhomboids", "back"]) {
      expect(muscleSlug(name)).toBe("upper-back");
    }
    for (const name of ["quads", "quadriceps"]) {
      expect(muscleSlug(name)).toBe("quadriceps");
    }
  });

  it("is case- and whitespace-insensitive", () => {
    expect(muscleSlug("  Upper Back ")).toBe("upper-back");
  });

  it("reports a word it has never seen as unknown, not as undrawable", () => {
    // The difference matters: null is a decision, undefined is a gap.
    expect(muscleSlug("gastrocnemius medialis")).toBeUndefined();
  });

  it("names every drawable muscle", () => {
    for (const slug of MUSCLES) expect(MUSCLE_NAME[slug]).toBeTruthy();
  });
});

describe("musclesOf", () => {
  it("weighs the target at 1 and supporters lower", () => {
    expect(
      musclesOf({
        targetMuscle: "pectorals",
        secondaryMuscles: ["triceps", "shoulders"],
      }),
    ).toEqual({
      chest: 1,
      triceps: SECONDARY_WEIGHT,
      deltoids: SECONDARY_WEIGHT,
    });
  });

  it("does not double-count a muscle listed as both", () => {
    expect(musclesOf({ targetMuscle: "lats", secondaryMuscles: ["upper back"] }))
      .toEqual({ "upper-back": 1 });
  });

  it("silently drops the undrawable supporters", () => {
    expect(
      musclesOf({ targetMuscle: "forearms", secondaryMuscles: ["hands", "wrists"] }),
    ).toEqual({ forearm: 1 });
  });

  it("gives a cardio exercise no muscles at all", () => {
    expect(
      musclesOf({ targetMuscle: "cardiovascular system", bodyPart: "cardio" }),
    ).toEqual({});
  });

  it("falls back to the body part for an exercise with no muscle data", () => {
    // A hand-written custom exercise — the case the fallback exists for.
    const weights = musclesOf({ bodyPart: "upper legs" });
    expect(weights).toEqual({ quadriceps: 0.4, hamstring: 0.35, gluteal: 0.25 });
  });

  it("spreads a body part's weight to exactly one set's worth", () => {
    for (const bodyPart of [
      "chest", "back", "shoulders", "upper arms", "lower arms",
      "waist", "upper legs", "lower legs", "neck",
    ]) {
      const total = Object.values(musclesOf({ bodyPart })).reduce((a, b) => a + b, 0);
      expect(total).toBeCloseTo(1, 6);
    }
  });

  it("prefers real metadata over the body-part fallback", () => {
    expect(musclesOf({ targetMuscle: "biceps", bodyPart: "upper arms" }))
      .toEqual({ biceps: 1 });
  });

  it("returns nothing for an exercise it knows nothing about", () => {
    expect(musclesOf({})).toEqual({});
    expect(musclesOf({ bodyPart: "somewhere else" })).toEqual({});
  });
});

describe("loadOf", () => {
  const bench = { chest: 1, triceps: SECONDARY_WEIGHT };
  const curl = { biceps: 1 };

  it("counts effective sets, not kilograms", () => {
    // Four sets of bench weigh four times one set, regardless of the load —
    // which is the whole point: leg press tonnage would swamp lateral raises.
    expect(loadOf([{ muscles: bench, sets: 4 }])).toEqual({
      chest: 4,
      triceps: 4 * SECONDARY_WEIGHT,
    });
  });

  it("accumulates across exercises", () => {
    const load = loadOf([
      { muscles: bench, sets: 3 },
      { muscles: curl, sets: 3 },
      { muscles: { triceps: 1 }, sets: 2 },
    ]);
    expect(load.chest).toBe(3);
    expect(load.biceps).toBe(3);
    expect(load.triceps).toBeCloseTo(3 * SECONDARY_WEIGHT + 2, 6);
  });

  it("ignores an entry with no completed sets", () => {
    expect(loadOf([{ muscles: bench, sets: 0 }])).toEqual({});
  });
});

describe("untrainedMuscles", () => {
  it("names what you have not touched, head to toe", () => {
    const missed = untrainedMuscles({ chest: 4, triceps: 1.6 });
    expect(missed).not.toContain("chest");
    expect(missed).toContain("hamstring");
    // Head-to-toe order, so the list reads like a body.
    expect(missed.indexOf("deltoids")).toBeLessThan(missed.indexOf("calves"));
  });

  it("names everything when nothing has been logged", () => {
    expect(untrainedMuscles({})).toHaveLength(MUSCLES.length);
  });
});

describe("levelsOf", () => {
  it("shades relative to the hardest-worked muscle by default", () => {
    const levels = levelsOf({ chest: 8, biceps: 4, calves: 1 });
    expect(levels.chest).toBe(4);
    expect(levels.biceps).toBe(2);
    expect(levels.calves).toBe(1);
    expect(levels.hamstring).toBe(0);
  });

  it("keeps an untrained muscle at zero however little the others did", () => {
    const levels = levelsOf({ chest: 0.001 });
    expect(levels.abs).toBe(0);
    // And the only trained muscle is the top of a relative scale by
    // definition, whatever its magnitude — which is exactly why an absolute
    // reading needs rules rather than this default.
    expect(levels.chest).toBe(4);
  });

  it("handles an empty window without dividing by zero", () => {
    const levels = levelsOf({});
    expect(Object.values(levels).every((l) => l === 0)).toBe(true);
  });

  it("keeps fixed bands when given absolute rules", () => {
    // A fatigue map must not renormalise: "recovered" has to mean recovered,
    // not "least tired thing on screen".
    const rules = [
      { at: 0.2, level: 1 as const },
      { at: 0.4, level: 2 as const },
      { at: 0.6, level: 3 as const },
      { at: 0.8, level: 4 as const },
    ];
    const rested = levelsOf({ chest: 0.1 }, rules);
    expect(rested.chest).toBe(0);
    const cooked = levelsOf({ chest: 0.9 }, rules);
    expect(cooked.chest).toBe(4);
    // Same relative shape, very different absolute reading.
    expect(levelsOf({ chest: 0.1 }).chest).toBe(4);
  });
});

describe("workedText", () => {
  it("names each muscle and its sets, most first", () => {
    expect(workedText({ triceps: 6, chest: 9, "upper-back": 0.4, biceps: 1 })).toBe("Chest 9 sets, triceps 6 sets, biceps 1 set, upper back 0.4 sets");
    expect(workedText({})).toBe("No muscles worked yet");
  });
});
