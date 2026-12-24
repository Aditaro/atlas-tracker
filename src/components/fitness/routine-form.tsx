"use client";

import { ArrowUp, Minus, Plus, X } from "lucide-react";
import { ExerciseField } from "@/components/fitness/exercise-field";
import { MusclesLine } from "@/components/fitness/muscles-line";
import { useRoutineForm } from "@/components/fitness/use-routine-form";
import { Button } from "@/components/ui/button";
import { DraftNotice } from "@/components/ui/draft-notice";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

const FIELD = "h-11 min-w-0 rounded-lg border border-border bg-surface-2 text-sm text-text";

/** A routine: its name, then an exercise a row with sets, reps and weight. */
export function RoutineForm({ routine }: { routine?: { id: string; name: string; text: string } }) {
  const { muscles, values, restored, discard, pending, error, save, setName, edit, add, remove, moveUp } = useRoutineForm(routine);

  return (
    <form onSubmit={save} className="mt-4 space-y-4">
      <DraftNotice restored={restored} onDiscard={discard} />
      <label className="block text-sm text-text-secondary">Routine name<input required maxLength={120} value={values.name} onChange={(e) => setName(e.target.value)} placeholder="Push day" className={INPUT_CLASS} /></label>
      <ol className="space-y-2">
        {values.lines.map((l, i) => {
          const what = l.name.trim() || `exercise ${i + 1}`;
          return (
            <li key={i} className="space-y-2 rounded-card bg-surface p-3">
              <div className="flex items-center gap-1">
                <ExerciseField label={`Exercise ${i + 1}`} value={l.name} onChange={(name) => edit(i, { name })} className={FIELD} />
                {i ? <button type="button" aria-label={`Move ${what} up`} onClick={() => moveUp(i)} className="press grid size-11 shrink-0 place-items-center rounded-lg text-text-muted"><ArrowUp className="size-4" /></button> : null}
                <button type="button" aria-label={`Remove ${what}`} onClick={() => remove(i)} className="press grid size-11 shrink-0 place-items-center rounded-lg text-text-muted"><X className="size-4" /></button>
              </div>
              {l.sets === null ? <Button type="button" variant="ghost" size="sm" className="h-11" onClick={() => edit(i, { sets: 3, reps: 8 })}>Add sets and reps</Button> : (
                <div className="flex flex-wrap items-end gap-2">
                  <Stepper label="Sets" of={what} value={l.sets} min={1} max={99} onChange={(sets) => edit(i, { sets })} />
                  <Stepper label={l.timed ? "Seconds" : "Reps"} of={what} value={l.reps ?? 0} step={l.timed ? 5 : 1} max={9999} onChange={(reps) => edit(i, { reps: reps || null })}
                    onLabel={() => edit(i, l.timed ? { timed: false, reps: 8 } : { timed: true, reps: 30 })} />
                  <label className="min-w-20 flex-1 text-xs text-text-muted">kg<input aria-label={`Weight for ${what}`} type="number" inputMode="decimal" min={0} max={9999} step="any" value={l.kg ?? ""} onChange={(e) => edit(i, { kg: e.target.value ? Number(e.target.value) : null })} className={`${FIELD} mt-1 w-full px-2 text-center`} /></label>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <Button type="button" className="w-full" onClick={add}><Plus className="size-4" aria-hidden />Add an exercise</Button>
      <MusclesLine muscles={muscles} />
      <FormError error={error} />
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>{pending ? "Saving…" : "Save routine"}</Button>
    </form>
  );
}

function Stepper({ label, of, value, step = 1, min = 0, max, onChange, onLabel }: { label: string; of: string; value: number; step?: number; min?: number; max: number; onChange: (n: number) => void; onLabel?: () => void }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(0, Math.round(n) || 0)));
  return (
    <div role="group" aria-label={`${label} for ${of}`} className="text-xs text-text-muted">
      {onLabel ? <button type="button" onClick={onLabel} aria-label={`Counting ${label.toLowerCase()} for ${of}. Switch`} className="-my-2 py-2 underline decoration-dotted underline-offset-4">{label}</button> : label}
      <div className="mt-1 flex rounded-lg border border-border bg-surface-2">
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} onClick={() => set(Math.max(min, value - step))} className="press grid size-11 place-items-center text-text-secondary"><Minus className="size-4" /></button>
        <input aria-label={label} inputMode="numeric" value={value || ""} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")))} data-numeric className="w-9 bg-transparent text-center text-base font-medium text-text" />
        <button type="button" aria-label={`More ${label.toLowerCase()}`} onClick={() => set(value + step)} className="press grid size-11 place-items-center text-text-secondary"><Plus className="size-4" /></button>
      </div>
    </div>
  );
}
