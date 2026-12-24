"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ExerciseRow } from "@/lib/queries/fitness";

/**
 * Pick an exercise to add to a running session.
 *
 * Searches the catalogue server-side rather than shipping 1,300 rows to the
 * phone — the library page already has the endpoint's shape, and a full
 * client-side index would be most of a megabyte for a list you scroll once.
 */
export function ExercisePicker({
  open,
  onClose,
  onPick,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (exercise: ExerciseRow) => void;
  busy?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<ExerciseRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    // Debounced: typing "bench" should be one request, not five.
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(
          `/api/fitness/exercises?search=${encodeURIComponent(search)}`,
          { signal: controller.signal },
        );
        if (response.ok) setRows(await response.json());
      } catch {
        // Aborted or offline — keep whatever is on screen.
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg">
      <header className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" />
          <input
            autoFocus
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search exercises"
            aria-label="Search exercises"
            className="h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none"
          />
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
          <X className="size-5" />
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        {loading && rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-text-muted">Searching…</p>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-text-muted">
            {search ? "Nothing matches that." : "Start typing to search."}
          </p>
        ) : (
          <ul className="space-y-2">
            {rows.map((exercise) => (
              <li key={exercise.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPick(exercise)}
                  className="w-full rounded-card border border-border bg-surface p-3 text-left transition-colors hover:bg-surface-2 disabled:opacity-60"
                >
                  <span className="block truncate text-sm font-medium">
                    {exercise.name}
                  </span>
                  <span className="block truncate text-xs text-text-muted">
                    {[exercise.targetMuscle, exercise.equipment]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
