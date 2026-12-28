"use client";

import { Plus } from "lucide-react";
import { ExerciseCard } from "@/components/fitness/exercise-card";
import { MusclesLine } from "@/components/fitness/muscles-line";
import { useWorkoutNoteForm, type WorkoutNoteValues } from "@/components/fitness/use-workout-note-form";
import { Button } from "@/components/ui/button";
import { DraftNotice } from "@/components/ui/draft-notice";
import { FormError } from "@/components/ui/form";
import { EFFORTS } from "@/lib/fitness/shared";
import type { RoutineText } from "@/lib/queries/workout-notes";

export type { WorkoutNoteValues };

const FIELD = "h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";
const chip = (on: boolean) => `min-h-10 rounded-full border px-3.5 text-sm transition-colors ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary hover:text-text"}`;

/** Your exercises with a row for each set, and a note for the rest, or just the note: write what you did the way you'd say it. */
export function WorkoutNoteForm({ initial, id: existingId, logged, routines, knownTags, today }: { initial: WorkoutNoteValues; id?: string; /** Its sets are stored apart from the text, so here there is only the note. */ logged?: boolean; routines: RoutineText[]; knownTags: string[]; today: string }) {
  const { rows, note, typed, typedToRows, setNote, addExercise, editExercise, removeExercise, muscles, values, set, restored, discard, keep, setKeep, tags, toggleTag, choose, busy, error, submit } = useWorkoutNoteForm({ initial, existingId, logged, routines });

  return (
    <form onSubmit={submit} className="mt-4 space-y-5">
      <DraftNotice restored={restored} onDiscard={discard} />
      {routines.length && !logged ? (
        <fieldset>
          <legend className="mb-2 text-sm text-text-secondary">Did a routine? Tap it</legend>
          <div className="flex flex-wrap gap-2">
            {routines.map((r) => <button key={r.id} type="button" aria-pressed={values.routineId === r.id} onClick={() => choose(r)} className={chip(values.routineId === r.id)}>{r.name}</button>)}
          </div>
        </fieldset>
      ) : null}

      {logged ? null : <section aria-label="Exercises" className="space-y-2">
        {rows.length ? <ol className="space-y-2">{rows.map((r, i) => <ExerciseCard key={i} line={r} at={i} onChange={(row) => editExercise(i, row)} onRemove={() => removeExercise(i)} />)}</ol> : null}
        <Button type="button" className="w-full" onClick={addExercise}><Plus className="size-4" aria-hidden />Add an exercise</Button>
      </section>}

      <div>
        <label className="block text-sm text-text-secondary">
          <span className="mb-1.5 block">{rows.length || logged ? "How did it go?" : "What did you do?"}</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={rows.length || logged ? 3 : 7} maxLength={4000}
            placeholder={rows.length || logged ? "Shoulder felt better today." : "Or just write it:\nBench press 2x8 60kg, 1x6 65kg\nPull ups 10, 8, 6\n\nShoulder felt better today."}
            className="w-full resize-y rounded-lg border border-border bg-surface-2 p-3 text-base leading-relaxed text-text" />
        </label>
        {logged ? <p className="mt-1.5 text-xs text-text-muted">The sets in this workout stay as they were logged.</p> : null}
        {typed && !logged ? <Button type="button" variant="ghost" size="sm" className="mt-1 h-11" onClick={typedToRows}>Show the sets you wrote as rows</Button> : null}
      </div>

      {logged ? null : <MusclesLine muscles={muscles} />}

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

      {logged ? null : <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="size-5" />Keep this as a routine I can reuse</label>}
      <FormError error={error} />
      <Button type="submit" variant="primary" size="lg" className="w-full sm:w-auto" disabled={busy}>{busy ? "Saving…" : existingId ? "Save changes" : "Save workout"}</Button>
    </form>
  );
}
