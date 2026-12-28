"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import {
  groupWorkouts,
  parseWorkoutCSV,
  type ImportedWorkout,
  type Source,
} from "@/lib/fitness/import-csv";

type Preview = {
  source: Source;
  workouts: ImportedWorkout[];
  sets: number;
  exerciseNames: string[];
  skipped: { line: number; reason: string }[];
  fileName: string;
  guessedKg?: boolean;
};

type Result = {
  workouts: number;
  sets: number;
  exercisesCreated: number;
  exercisesMatched: number;
  skipped: number;
};

/** Read the file here, show what it holds, and send it only when you say so. */
export function useImportForm() {
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    // Clearing the value is what lets you pick the SAME file again — otherwise
    // going away to check the CSV and coming back fires no change event at
    // all, and the page just looks broken.
    input.value = "";
    if (!file) return;

    setError(null);
    setResult(null);
    setPreview(null);

    try {
      // The phone lets you pick any file. A film would run the page out of memory.
      if (file.size > 24_000_000) return setError(`${file.name} is too big to be a workout export.`);
      const parsed = parseWorkoutCSV(await file.text());
      if (parsed.unrecognised) return setError(`${file.name} isn't a workout export. Pick the .csv file that Hevy, Strong or FitNotes made.`);
      setPreview({
        source: parsed.source,
        workouts: groupWorkouts(parsed.sets),
        sets: parsed.sets.length,
        exerciseNames: parsed.exerciseNames,
        skipped: parsed.skipped,
        fileName: file.name,
        guessedKg: parsed.guessedKg,
      });
    } catch {
      // A binary file, a bad encoding, something too big to hold. Say so,
      // rather than leaving an unhandled rejection and a blank screen.
      setError(`Couldn't read ${file.name}. Is it a CSV?`);
    }
  }

  async function confirm() {
    if (!preview) return;
    setPending(true);
    setError(null);

    const r = await jsonRequest("/api/fitness/import", "POST", {
      source: preview.source,
      workouts: preview.workouts.map((workout) => ({
        date: workout.date,
        name: workout.name,
        exercises: workout.exercises.map((entry) => ({
          exerciseName: entry.exerciseName,
          sets: entry.sets.map((set) => ({
            setIndex: set.setIndex,
            kind: set.kind,
            reps: set.reps,
            weightKg: set.weightKg,
            distanceM: set.distanceM,
            durationS: set.durationS,
            rpe: set.rpe,
          })),
        })),
      })),
    });

    if (!r.ok) {
      setError(r.body?.error ?? "That didn't import. Try again. Nothing comes in twice.");
      setPending(false);
      return;
    }

    setResult(r.body as Result);
    setPreview(null);
    setPending(false);
    router.refresh();
  }

  return {
    preview, result, pending, error, onFile, confirm,
    cancel: () => setPreview(null),
    importAnother: () => setResult(null),
    seeHistory: () => router.push("/fitness"),
  };
}
