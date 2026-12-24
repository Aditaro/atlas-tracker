"use client";

import { useSlipForm } from "@/components/habits/use-slip-form";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";

export function SlipForm({ habitId, today }: { habitId: string; today: string }) {
  const { date, setDate, note, setNote, trigger, setTrigger, mood, setMood, pending, error, submit } = useSlipForm({ habitId, today });

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 rounded-card border border-border bg-surface p-4">
      <h2 className="text-sm font-semibold">I slipped</h2>
      <label className="block text-sm text-text-secondary">
        Reflection note <span className="text-critical">*</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          required
          maxLength={2000}
          rows={3}
          placeholder="What happened, and what will I try next time?"
          className="mt-1.5 w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none focus:border-accent"
        />
      </label>
      <label className="block text-sm text-text-secondary">
        Date
        <input
          type="date"
          value={date}
          max={today}
          onChange={(event) => setDate(event.target.value)}
          required
          className="mt-1.5 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text"
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm text-text-secondary">
          Trigger (optional)
          <input
            value={trigger}
            onChange={(event) => setTrigger(event.target.value)}
            maxLength={200}
            className="mt-1.5 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text"
          />
        </label>
        <label className="block text-sm text-text-secondary">
          Mood (optional)
          <input
            value={mood}
            onChange={(event) => setMood(event.target.value)}
            maxLength={100}
            className="mt-1.5 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text"
          />
        </label>
      </div>
      <FormError error={error} />
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Saving…" : "Log slip"}
      </Button>
    </form>
  );
}
