"use client";

import { useHabitProgressForm } from "@/components/habits/use-habit-progress-form";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

/** A precise daily amount for measured habits; server validation remains final. */
export function HabitProgressForm({
  habitId,
  today,
  initialValue,
  targetValue,
  unit,
}: {
  habitId: string;
  today: string;
  initialValue: number;
  targetValue: number;
  unit: string | null;
}) {
  const { value, setValue, saving, error, submit } = useHabitProgressForm({ habitId, today, initialValue });

  const target = `Target: ${targetValue} ${unit ?? (targetValue === 1 ? "time" : "times")}`;

  return <form onSubmit={submit} className="space-y-2">
    <div className="flex items-end gap-2">
      <label className="min-w-0 flex-1">
        <span className="block text-[0.8125rem] text-text-muted">{target}</span>
        <input type="number" aria-label={`Today's amount. ${target}`} min="0" max="100000" step="any" inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} className={`${INPUT_CLASS} mt-2`} />
      </label>
      <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
    </div>
    <FormError error={error} />
  </form>;
}
