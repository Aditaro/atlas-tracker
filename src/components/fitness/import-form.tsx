"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  groupWorkouts,
  parseWorkoutCSV,
  type ImportedWorkout,
  type Source,
} from "@/lib/fitness/import-csv";

/**
 * Bring a history in from Hevy, Strong or FitNotes.
 *
 * The file is read HERE, in the browser, and you see exactly what will land
 * before anything is written: how many sessions, how many sets, which app it
 * came from, and every row that could not be read. An import that reports
 * "1,182 sets" while having quietly discarded forty of them is worse than one
 * that admits it — you would never find the gap afterwards.
 */

const SOURCE_LABEL: Record<Source, string> = {
  hevy: "Hevy",
  strong: "Strong",
  fitnotes: "FitNotes",
  unknown: "an unrecognised app",
};

type Preview = {
  source: Source;
  workouts: ImportedWorkout[];
  sets: number;
  exerciseNames: string[];
  skipped: { line: number; reason: string }[];
  fileName: string;
};

type Result = {
  workouts: number;
  sets: number;
  exercisesCreated: number;
  exercisesMatched: number;
  skipped: number;
};

export function ImportForm() {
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

    try {
      const parsed = parseWorkoutCSV(await file.text());
      setPreview({
        source: parsed.source,
        workouts: groupWorkouts(parsed.sets),
        sets: parsed.sets.length,
        exerciseNames: parsed.exerciseNames,
        skipped: parsed.skipped,
        fileName: file.name,
      });
    } catch {
      // A binary file, a bad encoding, something too big to hold. Say so,
      // rather than leaving an unhandled rejection and a blank screen.
      setPreview(null);
      setError(`Couldn't read ${file.name}. Is it a CSV?`);
    }
  }

  async function confirm() {
    if (!preview) return;
    setPending(true);
    setError(null);

    const response = await fetch("/api/fitness/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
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
      }),
    }).catch(() => null);

    const body = await response?.json().catch(() => null);
    if (!response?.ok) {
      setError(body?.error ?? "That didn't import. Check your connection.");
      setPending(false);
      return;
    }

    setResult(body as Result);
    setPreview(null);
    setPending(false);
    router.refresh();
  }

  if (result) {
    return (
      <Card className="mt-4">
        <p className="font-display text-2xl leading-none font-bold text-body">
          {result.workouts} session{result.workouts === 1 ? "" : "s"}
        </p>
        <p data-numeric className="mt-1 text-sm text-text-secondary">
          {result.sets} sets · {result.exercisesMatched} exercises matched
          {result.exercisesCreated > 0
            ? ` · ${result.exercisesCreated} added to your own`
            : ""}
        </p>
        {result.skipped > 0 ? (
          <p className="mt-2 text-xs text-text-muted">
            {result.skipped} session{result.skipped === 1 ? " was" : "s were"}{" "}
            already in Atlas and {result.skipped === 1 ? "was" : "were"} left
            alone.
          </p>
        ) : null}
        <div className="mt-4 flex gap-2">
          <Button variant="primary" size="sm" onClick={() => router.push("/fitness")}>
            See your history
          </Button>
          <Button size="sm" onClick={() => setResult(null)}>
            Import another
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      <Card>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-border-strong py-8 text-center">
          <Upload className="size-6 text-text-muted" aria-hidden />
          <span className="text-sm font-medium">Choose a CSV export</span>
          <span className="text-xs text-text-muted">
            Hevy, Strong or FitNotes
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={onFile}
            className="sr-only"
          />
        </label>
        <p className="mt-3 text-xs text-text-muted">
          Nothing is uploaded until you say so — the file is read on this device
          first, so you can see what it holds.
        </p>
        {error && !preview ? (
          <p role="alert" className="mt-3 text-sm text-critical">
            {error}
          </p>
        ) : null}
      </Card>

      {preview ? (
        <Card>
          <p className="text-sm">
            <span className="font-medium">{preview.fileName}</span> — looks like{" "}
            {SOURCE_LABEL[preview.source]}.
          </p>

          {preview.workouts.length === 0 ? (
            <p className="mt-2 text-sm text-text-muted">
              No sets in it that Atlas can read.
            </p>
          ) : (
            <>
              <p data-numeric className="mt-2 text-sm text-text-secondary">
                {preview.workouts.length} session
                {preview.workouts.length === 1 ? "" : "s"} · {preview.sets} sets ·{" "}
                {preview.exerciseNames.length} exercises
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {preview.workouts[0].date} to{" "}
                {preview.workouts[preview.workouts.length - 1].date}
              </p>
            </>
          )}

          {preview.skipped.length > 0 ? (
            <div className="mt-3 rounded-lg border border-border bg-surface-2 p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-warn">
                <AlertTriangle className="size-3.5" />
                {preview.skipped.length} row
                {preview.skipped.length === 1 ? "" : "s"} couldn&apos;t be read
              </p>
              <ul className="mt-1.5 space-y-0.5">
                {preview.skipped.slice(0, 5).map((row) => (
                  <li key={row.line} className="text-xs text-text-muted">
                    Line {row.line} — {row.reason}
                  </li>
                ))}
              </ul>
              {preview.skipped.length > 5 ? (
                <p className="mt-1 text-xs text-text-muted">
                  …and {preview.skipped.length - 5} more.
                </p>
              ) : null}
              <p className="mt-2 text-xs text-text-muted">
                Everything else will still import.
              </p>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="mt-3 text-sm text-critical">
              {error}
            </p>
          ) : null}

          <div className="mt-4 flex gap-2">
            <Button
              variant="primary"
              className="flex-1"
              disabled={pending || preview.workouts.length === 0}
              onClick={confirm}
            >
              {pending ? "Importing…" : "Import it"}
            </Button>
            <Button variant="ghost" onClick={() => setPreview(null)}>
              Cancel
            </Button>
          </div>

          <p className="mt-2 text-xs text-text-muted">
            Sessions you already have are left alone, and any exercise Atlas
            doesn&apos;t recognise is added to your own list rather than dropped.
          </p>
        </Card>
      ) : null}
    </div>
  );
}
