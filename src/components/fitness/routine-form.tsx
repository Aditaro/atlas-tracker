"use client";

import { Plus } from "lucide-react";
import { ExerciseCard } from "@/components/fitness/exercise-card";
import { MusclesLine } from "@/components/fitness/muscles-line";
import { useRoutineForm } from "@/components/fitness/use-routine-form";
import { Button } from "@/components/ui/button";
import { DraftNotice } from "@/components/ui/draft-notice";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { cn } from "@/lib/cn";

/** A routine: its name, then its exercises, each with a row for every set. */
export function RoutineForm({ routine }: { routine?: { id: string; name: string; text: string } }) {
  const { muscles, values, restored, discard, pending, error, save, setName, edit, add, remove, moveUp } = useRoutineForm(routine);

  return (
    <form onSubmit={save} className="mt-4 space-y-4">
      <DraftNotice restored={restored} onDiscard={discard} />
      <label className="block text-sm text-text-secondary">Routine name<input required maxLength={120} value={values.name} onChange={(e) => setName(e.target.value)} placeholder="Push day" className={cn(INPUT_CLASS, "text-base")} /></label>
      <ol className="space-y-2">
        {values.lines.map((l, i) => <ExerciseCard key={i} line={l} at={i} onChange={(line) => edit(i, line)} onRemove={() => remove(i)} onMoveUp={i ? () => moveUp(i) : undefined} />)}
      </ol>
      <Button type="button" className="w-full" onClick={add}><Plus className="size-4" aria-hidden />Add an exercise</Button>
      <MusclesLine muscles={muscles} />
      <FormError error={error} />
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>{pending ? "Saving…" : "Save routine"}</Button>
    </form>
  );
}
