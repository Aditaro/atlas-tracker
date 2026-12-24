"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { newId } from "@/lib/ids";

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
  const router = useRouter();
  const [value, setValue] = useState(String(initialValue));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0 || amount > 100_000) {
      setError("Enter an amount from 0 to 100,000.");
      return;
    }
    setSaving(true);
    setError(null);
    const response = await fetch("/api/habits/log", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ habitId, date: today, value: amount, logId: newId() }),
    }).catch(() => null);
    setSaving(false);
    if (!response?.ok) {
      const body = await response?.json().catch(() => null);
      setError(body?.error ?? "That amount did not save. Check your connection and try again.");
      return;
    }
    router.refresh();
  }

  return <form onSubmit={submit} className="mt-4 rounded-card border border-border bg-surface p-4">
    <div className="flex items-end gap-2">
      <label className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-text">Today&apos;s amount</span>
        <span className="mt-0.5 block text-xs text-text-muted">Target: {targetValue} {unit ?? "times"}</span>
        <input type="number" min="0" max="100000" step="any" inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-border bg-surface-2 px-3 text-sm" />
      </label>
      <Button type="submit" size="sm" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
    </div>
    {error ? <p role="alert" className="mt-2 text-sm text-critical">{error}</p> : null}
  </form>;
}
