"use client";

import { useEffect, useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import type { ExerciseRow } from "@/lib/queries/fitness";

/** The catalogue search behind the picker. Runs only while it is open. */
export function useExercisePicker(open: boolean) {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<ExerciseRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let current = true;
    // Debounced: typing "bench" should be one request, not five.
    const timer = setTimeout(async () => {
      setLoading(true);
      const r = await jsonRequest(`/api/fitness/exercises?search=${encodeURIComponent(search)}`, "GET");
      // A reply to an older search must not replace a newer one.
      if (!current) return;
      // Offline or refused: keep whatever is on screen.
      if (r.ok && r.body) setRows(r.body);
      setLoading(false);
    }, 250);

    return () => {
      current = false;
      clearTimeout(timer);
      setLoading(false);
    };
  }, [search, open]);

  return { search, setSearch, rows, loading };
}
