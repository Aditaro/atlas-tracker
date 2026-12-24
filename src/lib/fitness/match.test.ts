import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exerciseFinder, exercisesIn, musclesIn, type KnownExercise } from "./match";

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
});
