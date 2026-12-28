"use client";

import { useHabitProgressForm } from "@/components/habits/use-habit-progress-form";
import { Button } from "@/components/ui/button";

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

  return <form onSubmit={submit} className="rounded-card border border-border bg-surface p-4">
    <div className="flex items-end gap-2">
      <label className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-text">Today&apos;s amount</span>
        <span className="mt-0.5 block text-xs text-text-muted">Target: {targetValue} {unit ?? (targetValue === 1 ? "time" : "times")}</span>
        <input type="number" min="0" max="100000" step="any" inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-border bg-surface-2 px-3 text-sm" />
      </label>
      <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
    </div>
    {error ? <p role="alert" className="mt-2 text-sm text-critical">{error}</p> : null}
  </form>;
}
