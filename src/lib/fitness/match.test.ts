import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { asLogged, exerciseFinder, exercisesIn, musclesIn, setsInText, volumeInText, type KnownExercise } from "./match";

// The list that ships, read straight out of its migration.
const known: KnownExercise[] = [...readFileSync("src/db/migrations/0038_exercise_list.sql", "utf8").matchAll(/^\((?:NULL|'\d+'),'((?:[^']|'')*)',(?:NULL|'[^']*'),(?:NULL|'([^']*)'),(?:NULL|'([^']*)'),(?:NULL|'([^']*)')/gm)]
  .map((m) => ({ name: m[1].replaceAll("''", "'"), bodyPart: m[2] ?? null, targetMuscle: m[3] ?? null, secondaryMuscles: m[4] ? JSON.parse(m[4]) : [] }));
const find = exerciseFinder(known);

describe("typed workouts", () => {
  it("knows the list that ships", () => expect(known.length).toBeGreaterThan(1300));
  it("finds the main muscle of what people type", () => {
    const cases: [string, string][] = [
      ["Bench press", "Chest"], ["incline db press", "Chest"], ["Push ups", "Chest"], ["Pushups", "Chest"], ["Rows", "Upper back"], ["Pull-ups", "Upper back"], ["pullups", "Upper back"], ["Lat pulldown", "Upper back"],
      ["OHP", "Shoulders"], ["Shoulder press", "Shoulders"], ["Lateral raises", "Shoulders"], ["Bicep curls", "Biceps"], ["Hammer curl", "Biceps"], ["Tricep pushdown", "Triceps"], ["Skull crushers", "Triceps"],
      ["Leg extension", "Quads"], ["Leg curls", "Hamstrings"], ["RDL", "Hamstrings"], ["Hip thrust", "Glutes"], ["Calf raises", "Calves"], ["Crunches", "Abs"], ["Plank", "Abs"],
    ];
    expect(cases.map(([typed]) => [typed, musclesIn(`${typed} 3x8 60kg`, find)[0]])).toEqual(cases);
    expect(["Squats", "Deadlift", "Lunges"].map((t) => musclesIn(`${t} 5x5`, find).some((m) => ["Quads", "Glutes", "Hamstrings"].includes(m)))).toEqual([true, true, true]);
  });
  it("reads sets, reps, seconds and weight, however the line is dressed up", () => {
    const read = (t: string) => exercisesIn(t, find).map(({ sets, reps, seconds, kg }) => [sets, reps, seconds, kg]);
    expect(read("- Bench press: 3 x 8 @ 60 kg, slow\n2. Pull ups 3x8-10\nPlank 3x45s\nSquat 5 sets 100kg")).toEqual([[3, 8, null, 60], [3, 8, null, null], [3, null, 45, null], [5, null, null, 100]]);
  });
  it("leaves out what isn't an exercise", () => {
    expect(musclesIn("Shoulder felt better today.\nSlept 8 hours\nxyzzy 3x8\n\nBack tomorrow", find)).toEqual([]);
    expect(musclesIn("Leg press", find)).not.toEqual([]); // no sets, but exactly an exercise
  });
  it("counts sets that differ, each with its own weight", () => {
    const typed = exercisesIn("Bench press 1x8 60kg, 1x8 62.5kg, 1x6 65kg\nPull ups 10, 8, 6\n1. Plank 2x1min\nSquat 8@100lb, 6@120lb", find);
    expect(typed.map(({ sets, reps, seconds, kg }) => [sets, reps, seconds, kg && Math.round(kg)])).toEqual([[1, 8, null, 60], [1, 8, null, 63], [1, 6, null, 65], [1, 10, null, null], [1, 8, null, null], [1, 6, null, null], [2, null, 60, null], [1, 8, null, 45], [1, 6, null, 54]]);
    expect(asLogged(typed.slice(0, 3)).map((s) => [s.setIndex, s.weightKg, s.reps, s.completed])).toEqual([[0, 60, 8, true], [1, 62.5, 8, true], [2, 65, 6, true]]);
  });
  it("adds up what was lifted", () => {
    expect(volumeInText("Bench press 3x8 60kg\nShoulder felt better")).toBe(1440);
    expect(volumeInText("Bench press 1x8 60kg, 1x8 62.5kg, 1x6 65kg slow\nMy own odd move 2x5 10kg")).toBe(480 + 500 + 390 + 100);
    expect(volumeInText("Squat 1x1 100lb")).toBeCloseTo(45.359, 2);
    // Holds, bodyweight and plain words lift nothing. A line it isn't sure of still counts what is clearly sets.
    expect(volumeInText("Plank 3x45s 10kg\nPull ups 3x8\nWeighed 70kg today\nSlept 8 hours")).toBe(0);
    expect(volumeInText("Squat 5x5 100kg then 3x3 110kg")).toBe(3490);
    expect(setsInText("Bench press 2x8 60kg, 1x6 65kg\nPull ups 3x8-10\nDips\nFelt good")).toBe(6);
    const lines: [string, number, number][] = [
      ["Bench 60kg 3x8", 1440, 3], ["Bench 60kg 3x8, 65kg 2x6", 2220, 5], ["Bench 3x8 62,5kg", 1500, 3], ["Bench 3x8 60kg rest 90s", 1440, 3], ["Bench 2x8 60kg, 1x6 65kg felt 8/10", 1350, 3],
      ["Bench 3x8 135lb felt 8/10", 1470, 3], ["Squat 5x5 225lb then 3x3 245lb", 3552, 8], ["Bench 80x5", 0, 1], ["Bench 60x8, 65x6", 0, 2], ["Bench 3x8, Squat 5x5", 0, 3], ["Squat 5x5 @ 75 %", 0, 5], ["Bodyweight 82,5", 0, 0], ["Steps 12,500", 0, 0],
    ];
    expect(lines.map(([t]) => [t, Math.round(volumeInText(t)), setsInText(t)])).toEqual(lines);
    expect(exercisesIn("Bench 60kg 3x8", find)[0]?.exercise.targetMuscle).toBe("pectorals");
  });
});
