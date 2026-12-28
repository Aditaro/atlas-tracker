import { loadOf, MUSCLE_NAME, musclesOf, workedMuscles, type ExerciseMuscles, type MuscleWeights } from "@/lib/fitness/muscles";
import { groupsOf, MOST_SETS, readLine, weightTyped, type SetGroup } from "@/lib/fitness/routine-text";
import type { LoggedSet } from "@/lib/fitness/sets";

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
  // The same few names come up in nearly every workout.
  const seen = new Map<string, KnownExercise | null>();
  return (name: string, loosely = true): KnownExercise | null => {
    const key = `${loosely}${name}`, was = seen.get(key);
    if (was !== undefined) return was;
    const now = look(name, loosely);
    seen.set(key, now);
    return now;
  };
  function look(name: string, loosely: boolean): KnownExercise | null {
    const words = [...new Set(exerciseWords(name))];
    if (!words.length) return null;
    const same = exact.get([...words].sort().join(" "));
    if (same || !loosely) return same ?? null;
    const fits = list.filter((k) => words.every((w) => k.words.has(w))).map((k) => k.exercise);
    const votes = new Map<string, number>();
    for (const f of fits) votes.set(f.targetMuscle ?? "", (votes.get(f.targetMuscle ?? "") ?? 0) + 1);
    const most = Math.max(0, ...votes.values());
    return fits.filter((f) => votes.get(f.targetMuscle ?? "") === most).sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name))[0] ?? null;
  }
}

/** For a line readLine is not sure of: every "3x8" or "3 sets" on it, up to the first words that could be about something else. */
const LOOSE = /(\d{1,3})\s*(?:[x×]\s*(\d{1,4})\s*(s(?:ec(?:ond)?s?)?\b)?|sets?\b)/gi;
const WEIGHT = String.raw`(\d{1,4}(?:\.\d{1,3})?)\s*(kg|lb)s?`;
const kilos = (m: RegExpExecArray | null) => (m ? weightTyped(Number(m[1]), /lb/i.test(m[2]) ? true : undefined) : null);

function setsOn(line: string): { name: string; groups: SetGroup[] } | null {
  const read = readLine(line);
  if (read) return { name: read.name, groups: groupsOf(read) };
  const text = line.replace(/(?<![\d.,x×])(\d{1,3}),(\d{1,2})(?=\s*(?:kg|lb))/gi, "$1.$2"); // 62,5kg
  const found = [...text.matchAll(LOOSE)].filter((m) => /\p{L}.*[\s:,-]$/u.test(text.slice(0, m.index)));
  if (!found.length) return null;
  // "Bench 60kg 3x8": the weight comes first, for that and for each one after it.
  const before = new RegExp(String.raw`[\s:,-]+${WEIGHT}[\s:,-]*$`, "i"), start = text.slice(0, found[0].index), first = before.exec(start);
  const groups: SetGroup[] = [];
  let kg = kilos(first);
  for (const [i, m] of found.entries()) {
    const end = m.index + m[0].length, between = i ? text.slice(found[i - 1].index + found[i - 1][0].length, m.index) : "";
    if (/\p{L}/u.test(between.replace(/\b(?:then|and|drop|down|to|at|reps?)\b|\d\s*(?:kg|lb)s?\b/gi, ""))) break;
    if (!first) kg = kilos(new RegExp(WEIGHT, "i").exec(text.slice(end, found[i + 1]?.index)));
    else if (i) kg = kilos(new RegExp(WEIGHT, "i").exec(between)) ?? kg;
    const sets = Number(m[1]), reps = m[2] ? Number(m[2]) : null;
    groups.push({ sets: reps !== null && sets > MOST_SETS ? 1 : sets, reps, timed: Boolean(m[3]), kg });
  }
  return { name: first ? start.slice(0, first.index) : start.replace(/[\s:,-]+$/, ""), groups };
}
const linesOf = (text: string) => text.split("\n").map((raw) => raw.trim().replace(/^[-*•]\s*/, "").replace(/^\d+[.)]\s+/, ""));

/**
 * The exercises in a workout's text, one for each run of equal sets. A line with no sets only counts if it is exactly
 * an exercise's name, so "Shoulder felt better" isn't one.
 */
export function exercisesIn(text: string, find: ReturnType<typeof exerciseFinder>): TypedExercise[] {
  return linesOf(text).flatMap((line) => {
    const on = setsOn(line), exercise = on ? find(on.name) : find(line, false);
    if (!exercise) return [];
    if (!on) return [{ exercise, sets: 1, reps: null, seconds: null, kg: null }];
    return on.groups.map(({ sets, reps, timed, kg }) => ({ exercise, sets, reps: timed ? null : reps, seconds: timed ? reps : null, kg }));
  });
}

/** Written sets as if they had been logged one by one. */
export const asLogged = (typed: readonly Omit<TypedExercise, "exercise">[]): LoggedSet[] =>
  typed.flatMap((t) => Array.from({ length: t.sets }, () => t))
    .map((t, setIndex) => ({ setIndex, kind: "normal", reps: t.reps, weightKg: t.kg, distanceM: null, durationS: t.seconds, completed: true }));

const groupsIn = (text: string) => linesOf(text).flatMap((line) => setsOn(line)?.groups ?? []);
/** Total kilograms lifted in a workout's text. It needs no list of exercises: sets, reps and a weight are enough. */
export const volumeInText = (text: string) => groupsIn(text).reduce((sum, g) => sum + (g.timed ? 0 : g.sets * (g.reps ?? 0) * (g.kg ?? 0)), 0);
export const setsInText = (text: string) => groupsIn(text).reduce((sum, g) => sum + g.sets, 0);

/** What was worked most, named, for one line of text: "Chest, Triceps, Shoulders". */
export function mostWorked(load: MuscleWeights, max = 4): string[] {
  return workedMuscles(load).slice(0, max).map((s) => MUSCLE_NAME[s]);
}

export const musclesIn = (text: string, find: ReturnType<typeof exerciseFinder>) =>
  mostWorked(loadOf(exercisesIn(text, find).map((t) => ({ muscles: musclesOf(t.exercise), sets: t.sets }))));
