"use client";

import { AlertTriangle, Upload } from "lucide-react";
import { useImportForm } from "@/components/fitness/use-import-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LOCALE, shortDate } from "@/lib/dates";
import type { Source } from "@/lib/fitness/import-csv";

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

const count = (n: number, one: string) => `${n.toLocaleString(LOCALE)} ${one}${n === 1 ? "" : "s"}`;
const longDate = (date: string) => `${shortDate(date)} ${date.slice(0, 4)}`;

export function ImportForm() {
  const { preview, result, pending, error, onFile, confirm, cancel, importAnother, seeHistory } = useImportForm();

  if (result) {
    return (
      <Card className="cut-card mt-4">
        <p className="font-display text-2xl font-bold">{count(result.workouts, "workout")} added</p>
        <p data-numeric className="mt-1 text-sm text-text-secondary">{count(result.sets, "set")}, across {count(result.exercisesMatched + result.exercisesCreated, "exercise")}</p>
        {result.exercisesCreated > 0 ? <p className="mt-2 text-sm text-text-muted">{count(result.exercisesCreated, "exercise")} Atlas didn&apos;t know went on your own list.</p> : null}
        {result.skipped > 0 ? <p className="mt-2 text-sm text-text-muted">{count(result.skipped, "workout")} already in Atlas {result.skipped === 1 ? "was" : "were"} left alone.</p> : null}
        <div className="mt-4 flex gap-2">
          <Button variant="primary" onClick={seeHistory}>
            See your history
          </Button>
          <Button onClick={importAnother}>
            Import another
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      <div>
        <label className="press flex cursor-pointer flex-col items-center gap-2 rounded-card border border-dashed border-border-strong py-8 text-center">
          <Upload className="size-6 text-body" aria-hidden />
          <span className="text-[0.9375rem] font-semibold">Choose a CSV export</span>
          <span className="text-[0.8125rem] text-text-muted">Hevy, Strong or FitNotes</span>
          <input type="file" accept=".csv,text/csv" onChange={onFile} className="sr-only" />
        </label>
        <p className="mt-3 text-[0.8125rem] text-text-muted">The file is read on this device first, so you can see what it holds. Nothing is added until you say so.</p>
        {error && !preview ? (
          <p role="alert" className="mt-3 text-sm break-words text-critical">
            {error}
          </p>
        ) : null}
      </div>

      {preview ? (
        <Card>
          <p className="text-sm">
            <span className="font-medium">{preview.fileName}</span> looks like {SOURCE_LABEL[preview.source]}.
          </p>

          {preview.workouts.length === 0 ? (
            <p className="mt-2 text-sm text-text-muted">
              No sets in it that Atlas can read.
            </p>
          ) : (
            <>
              <p className="mt-2 font-display text-2xl font-bold">{count(preview.workouts.length, "workout")}</p>
              <p data-numeric className="text-sm text-text-secondary">{count(preview.sets, "set")}, across {count(preview.exerciseNames.length, "exercise")}</p>
              <p className="mt-1 text-[0.8125rem] text-text-muted">From {longDate(preview.workouts[0].date)} to {longDate(preview.workouts[preview.workouts.length - 1].date)}</p>
            </>
          )}

          {preview.guessedKg ? <p className="mt-2 text-sm text-warn">This file doesn&apos;t say kg or pounds, so Atlas reads its weights as kg. If you lift in pounds, switch the app to kg and export again.</p> : null}

          {preview.skipped.length > 0 ? (
            <div className="mt-3 rounded-lg border border-border bg-surface-2 p-3">
              <p className="flex items-center gap-1.5 text-sm font-medium text-warn">
                <AlertTriangle className="size-3.5" />
                {preview.skipped.length} row
                {preview.skipped.length === 1 ? "" : "s"} couldn&apos;t be read
              </p>
              <ul className="mt-1.5 space-y-0.5">
                {preview.skipped.slice(0, 5).map((row) => (
                  <li key={row.line} className="text-xs text-text-muted">
                    Row {row.line}: {row.reason}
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
            <p role="alert" className="mt-3 text-sm break-words text-critical">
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
            <Button variant="ghost" onClick={cancel}>
              Cancel
            </Button>
          </div>

          <p className="mt-3 text-[0.8125rem] text-text-muted">
            Workouts you already have are left alone, and an exercise Atlas
            doesn&apos;t know is added to your own list.
          </p>
        </Card>
      ) : null}
    </div>
  );
}
