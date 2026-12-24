import { loadOf, MUSCLE_NAME, MUSCLES, musclesOf, type ExerciseMuscles, type MuscleWeights } from "@/lib/fitness/muscles";

/**
 * Which exercises a workout written as text means, and so which muscles it worked. Worked out each time it is
 * shown and never saved, so a better match later improves old workouts too.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */
export type KnownExercise = ExerciseMuscles & { name: string };
export type TypedExercise = { exercise: KnownExercise; sets: number; reps: number | null; seconds: number | null; kg: number | null };

const SHORT: Record<string, string> = {
  db: "dumbbell", bb: "barbell", kb: "kettlebell", ohp: "overhead press", rdl: "romanian deadlift", pushup: "push up", pullup: "pull up", chinup: "chin up",
  situp: "sit up", pushdown: "push down", pressdown: "push down", flye: "fly", flie: "fly",
};
/** "Pull-Ups (each side)" and "pull up" are the same words. */
export function exerciseWords(name: string): string[] {
  return name.toLowerCase().replace(/\([^)]*\)/g, " ").split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).flatMap((w) => {
    const one = /(?:ch|sh|ss|x)es$/.test(w) ? w.slice(0, -2) : w.length > 2 && /[^s]s$/.test(w) ? w.slice(0, -1) : w;
    return (SHORT[one] ?? one).split(" ");
  });
}

/**
 * Finds what a name means: the exercise called that, or the plainest of those with all its words. "Bench press" fits
 * dozens, so the muscle most of them train decides, and the shortest name that trains it wins.
 */
export function exerciseFinder(known: readonly KnownExercise[]) {
  const list = known.map((exercise) => ({ exercise, words: new Set(exerciseWords(exercise.name)) }));
  const exact = new Map(list.map((k) => [[...k.words].sort().join(" "), k.exercise]));
  return (name: string, loosely = true): KnownExercise | null => {
    const words = [...new Set(exerciseWords(name))];
    if (!words.length) return null;
    const same = exact.get([...words].sort().join(" "));
    if (same || !loosely) return same ?? null;
    const fits = list.filter((k) => words.every((w) => k.words.has(w))).map((k) => k.exercise);
    const votes = new Map<string, number>();
    for (const f of fits) votes.set(f.targetMuscle ?? "", (votes.get(f.targetMuscle ?? "") ?? 0) + 1);
    const most = Math.max(0, ...votes.values());
    return fits.filter((f) => votes.get(f.targetMuscle ?? "") === most).sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name))[0] ?? null;
  };
}

const LINE = /^(.*?\S)[\s:,-]+(\d{1,2})\s*(?:[x×]\s*(\d{1,4})\s*(s(?:ec(?:ond)?s?)?\b)?|sets?\b)(?:.*?(\d{1,4}(?:\.\d{1,3})?)\s*kg)?/i;

/** The exercises in a workout's text. A line with no sets only counts if it is exactly an exercise's name, so "Shoulder felt better" isn't one. */
export function exercisesIn(text: string, find: ReturnType<typeof exerciseFinder>): TypedExercise[] {
  return text.split("\n").flatMap((raw) => {
    const line = raw.trim().replace(/^[-*•]\s*/, "").replace(/^\d+[.)]\s+/, ""), m = LINE.exec(line);
    const exercise = m ? find(m[1]) : find(line, false);
    if (!exercise) return [];
    const count = m?.[3] ? Number(m[3]) : null;
    return [{ exercise, sets: m ? Number(m[2]) : 1, reps: m?.[4] ? null : count, seconds: m?.[4] ? count : null, kg: m?.[5] ? Number(m[5]) : null }];
  });
}

/** What was worked most, named, for one line of text: "Chest, Triceps, Shoulders". */
export function mostWorked(load: MuscleWeights, max = 4): string[] {
  return MUSCLES.filter((s) => load[s]).sort((a, b) => load[b]! - load[a]!).slice(0, max).map((s) => MUSCLE_NAME[s]);
}

export const musclesIn = (text: string, find: ReturnType<typeof exerciseFinder>) =>
  mostWorked(loadOf(exercisesIn(text, find).map((t) => ({ muscles: musclesOf(t.exercise), sets: t.sets }))));
