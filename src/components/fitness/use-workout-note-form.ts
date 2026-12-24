"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMuscles } from "@/components/fitness/use-muscles";
import { useDraft } from "@/components/ui/use-draft";
import { jsonRequest } from "@/lib/api-client";
import { parseTags } from "@/lib/voice-shared";
import type { RoutineText } from "@/lib/queries/workout-notes";

export type WorkoutNoteValues = { name: string; notes: string; date: string; effort: number | null; tags: string; routineId: string | null };

export function useWorkoutNoteForm({ initial, existingId, routines }: { initial: WorkoutNoteValues; existingId?: string; routines: RoutineText[] }) {
  const router = useRouter();
  const { id, values, setValues, restored, clear, discard } = useDraft(`workout:${existingId ?? initial.routineId ?? "new"}`, initial, existingId);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof WorkoutNoteValues>(key: K, value: WorkoutNoteValues[K]) => setValues((v) => ({ ...v, [key]: value }));

  const tags = parseTags(values.tags);
  const toggleTag = (tag: string) => set("tags", (tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag]).join(", "));

  function choose(routine: RoutineText) {
    if (values.routineId === routine.id) return setValues((v) => ({ ...v, routineId: null }));
    // Only ever fill an empty box or swap one untouched routine for another; never wipe what you wrote.
    const untouched = !values.notes.trim() || routines.some((r) => r.text === values.notes);
    setValues((v) => ({ ...v, routineId: routine.id, name: routine.name, notes: untouched ? routine.text : v.notes }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!values.notes.trim() && !values.name.trim()) return setError("Write what you did, or pick a routine");
    if (keep && !values.name.trim()) return setError("Give the routine a name so you can find it again");
    setBusy(true); setError(null);
    const res = await jsonRequest("/api/fitness/log", "PUT", { ...values, id, saveRoutine: keep });
    if (!res.ok) { setBusy(false); return setError(res.body?.error ?? "That didn't save. What you wrote is still here, so try again."); }
    clear();
    router.push(existingId ? `/fitness/${id}` : "/fitness");
    router.refresh();
  }

  return { muscles: useMuscles(values.notes), values, set, restored, discard, keep, setKeep, tags, toggleTag, choose, busy, error, submit };
}
