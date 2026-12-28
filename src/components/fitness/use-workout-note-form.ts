"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useMuscles } from "@/components/fitness/use-muscles";
import { useDraft } from "@/components/ui/use-draft";
import { jsonRequest } from "@/lib/api-client";
import { parseTags } from "@/lib/voice-shared";
import { joinWorkout, splitWorkout, withNewRow, withNote, withTypedRows, type WorkoutParts, type WorkoutRow } from "@/lib/fitness/workout-parts";
import type { RoutineText } from "@/lib/queries/workout-notes";

export type WorkoutNoteValues = { name: string; notes: string; date: string; effort: number | null; tags: string; routineId: string | null };

/** `notes` is always the whole text, and what is saved. `parts` is the same text taken apart, once you've changed something in it. */
type Values = WorkoutNoteValues & { parts?: WorkoutParts };

export function useWorkoutNoteForm({ initial, existingId, logged, routines }: { initial: WorkoutNoteValues; existingId?: string; logged?: boolean; routines: RoutineText[] }) {
  const router = useRouter();
  const { id, values, setValues, restored, clear, discard } = useDraft<Values>(`workout:${existingId ?? initial.routineId ?? "new"}`, initial, existingId);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof WorkoutNoteValues>(key: K, value: WorkoutNoteValues[K]) => setValues((v) => ({ ...v, [key]: value }));

  const parts = useMemo(() => (logged ? { rows: [], note: values.notes } : values.parts ?? splitWorkout(values.notes)), [logged, values.parts, values.notes]);
  const setParts = (change: (p: WorkoutParts) => WorkoutParts) => setValues((v) => {
    const next = change(v.parts ?? splitWorkout(v.notes)), notes = joinWorkout(next);
    // Back to how it was: nothing taken apart, so no draft is kept for it.
    const asBefore = notes === initial.notes && next.rows.every((r) => r.name.trim()) && splitWorkout(notes).note === next.note;
    return { ...v, notes, parts: asBefore ? undefined : next };
  });
  const setRows = (change: (rows: WorkoutRow[]) => WorkoutRow[]) => setParts((p) => ({ ...p, rows: change(p.rows) }));
  const unnamed = parts.rows.findIndex((r) => !r.name.trim() && (r.reps || r.kg || r.more));

  const tags = parseTags(values.tags);
  const toggleTag = (tag: string) => set("tags", (tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag]).join(", "));

  function choose(routine: RoutineText) {
    if (values.routineId === routine.id) return setValues((v) => ({ ...v, routineId: null }));
    // Only ever fill an empty box or swap one untouched routine for another; never wipe what you wrote.
    const untouched = unnamed < 0 && (!values.notes.trim() || routines.some((r) => r.text === values.notes));
    setValues((v) => ({ ...v, routineId: routine.id, name: routine.name, ...(untouched ? { notes: routine.text, parts: undefined } : {}) }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (unnamed >= 0) return setError(`Exercise ${unnamed + 1} has no name yet`);
    if (!values.notes.trim() && !values.name.trim()) return setError("Write what you did, or pick a routine");
    if (keep && !values.name.trim()) return setError("Give the routine a name so you can find it again");
    if (values.notes.trim().length > 4000) return setError("That's more than one workout can hold. Make the note a little shorter");
    setBusy(true); setError(null);
    const res = await jsonRequest("/api/fitness/log", "PUT", { ...values, parts: undefined, id, saveRoutine: keep });
    if (!res.ok) { setBusy(false); return setError(res.body?.error ?? "That didn't save. What you wrote is still here, so try again."); }
    clear();
    router.push(existingId ? `/fitness/${id}` : "/fitness");
    router.refresh();
  }

  return {
    rows: parts.rows, note: parts.note,
    /** Exercises typed into the note, which can become rows too. */
    typed: useMemo(() => splitWorkout(parts.note).rows.length, [parts.note]),
    typedToRows: () => setParts(withTypedRows),
    setNote: (note: string) => logged ? set("notes", note) : setParts((p) => withNote(p, note)),
    addExercise: () => setParts(withNewRow),
    editExercise: (at: number, row: WorkoutRow) => setRows((rows) => rows.map((r, i) => (i === at ? { ...row, raw: undefined } : r))),
    removeExercise: (at: number) => setRows((rows) => rows.filter((_, i) => i !== at)),
    muscles: useMuscles(values.notes), values, set, restored, discard, keep, setKeep, tags, toggleTag, choose, busy, error, submit,
  };
}
