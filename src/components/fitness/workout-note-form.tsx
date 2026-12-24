"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DraftNotice } from "@/components/ui/draft-notice";
import { FormError } from "@/components/ui/form";
import { useDraft } from "@/components/ui/use-draft";
import { jsonRequest } from "@/lib/api-client";
import { EFFORTS } from "@/lib/fitness/shared";
import type { RoutineText } from "@/lib/queries/workout-notes";

export type WorkoutNoteValues = { name: string; notes: string; date: string; effort: number | null; tags: string; routineId: string | null };
const FIELD = "h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";
const chip = (on: boolean) => `min-h-10 rounded-full border px-3.5 text-sm transition-colors ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary hover:text-text"}`;

/** Write what you did the way you'd say it. A routine is just text you can bring back with one tap. */
export function WorkoutNoteForm({ initial, id: existingId, routines, knownTags, today }: { initial: WorkoutNoteValues; id?: string; routines: RoutineText[]; knownTags: string[]; today: string }) {
  const router = useRouter();
  const { id, values, setValues, restored, clear, discard } = useDraft(existingId ? `workout:${existingId}` : "workout:new", initial, existingId);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof WorkoutNoteValues>(key: K, value: WorkoutNoteValues[K]) => setValues((v) => ({ ...v, [key]: value }));

  const tags = values.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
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

  return (
    <form onSubmit={submit} className="mt-4 space-y-5">
      <DraftNotice restored={restored} onDiscard={discard} />
      {routines.length ? (
        <fieldset>
          <legend className="mb-2 text-sm text-text-secondary">Did a routine? Tap it</legend>
          <div className="flex flex-wrap gap-2">
            {routines.map((r) => <button key={r.id} type="button" aria-pressed={values.routineId === r.id} onClick={() => choose(r)} className={chip(values.routineId === r.id)}>{r.name}</button>)}
          </div>
        </fieldset>
      ) : null}

      <label className="block text-sm text-text-secondary">
        <span className="mb-1.5 block">What did you do?</span>
        <textarea value={values.notes} onChange={(e) => set("notes", e.target.value)} rows={9} maxLength={4000}
          placeholder={"Bench press 3x8 60kg\nIncline dumbbell 3x10 22kg\n\nShoulder felt better today."}
          className="min-h-52 w-full resize-y rounded-lg border border-border bg-surface-2 p-3 text-base leading-relaxed text-text" />
      </label>

      <fieldset>
        <legend className="mb-2 text-sm text-text-secondary">How did it feel?</legend>
        <div className="flex flex-wrap gap-2">
          {EFFORTS.map((e) => <button key={e.value} type="button" aria-pressed={values.effort === e.value} onClick={() => set("effort", values.effort === e.value ? null : e.value)} className={chip(values.effort === e.value)}>{e.label}</button>)}
        </div>
      </fieldset>

      <div>
        <label className="block text-sm text-text-secondary">
          <span className="mb-1.5 block">Tags</span>
          <input value={values.tags} onChange={(e) => set("tags", e.target.value)} placeholder="push, chest" maxLength={300} autoCapitalize="none" className={FIELD} />
        </label>
        {knownTags.length ? <div className="mt-2 flex flex-wrap gap-2">{knownTags.map((t) => <button key={t} type="button" aria-pressed={tags.includes(t)} onClick={() => toggleTag(t)} className={chip(tags.includes(t))}>{t}</button>)}</div> : null}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm text-text-secondary"><span className="mb-1.5 block">Name</span><input value={values.name} onChange={(e) => set("name", e.target.value)} placeholder="Push day" maxLength={120} className={FIELD} /></label>
        <label className="block text-sm text-text-secondary"><span className="mb-1.5 block">Date</span><input type="date" required max={today} value={values.date} onChange={(e) => set("date", e.target.value)} className={FIELD} /></label>
      </div>

      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="size-5 accent-accent" />Keep this as a routine I can reuse</label>
      <FormError error={error} />
      <Button type="submit" variant="primary" size="lg" className="w-full sm:w-auto" disabled={busy}>{busy ? "Saving…" : existingId ? "Save changes" : "Save workout"}</Button>
    </form>
  );
}
