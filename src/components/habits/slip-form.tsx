"use client";

import { useSlipForm } from "@/components/habits/use-slip-form";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

export function SlipForm({ habitId, today }: { habitId: string; today: string }) {
  const { date, setDate, note, setNote, trigger, setTrigger, mood, setMood, pending, error, submit } = useSlipForm({ habitId, today });

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm text-text-secondary">
        Reflection note <span className="text-critical">*</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          required
          maxLength={2000}
          rows={3}
          placeholder="What happened, and what will I try next time?"
          className={`${INPUT_CLASS} h-auto py-2`}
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
          className={INPUT_CLASS}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm text-text-secondary">
          Trigger (optional)
          <input
            value={trigger}
            onChange={(event) => setTrigger(event.target.value)}
            maxLength={200}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm text-text-secondary">
          Mood (optional)
          <input
            value={mood}
            onChange={(event) => setMood(event.target.value)}
            maxLength={100}
            className={INPUT_CLASS}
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
