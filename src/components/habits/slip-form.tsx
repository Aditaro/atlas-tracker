"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { newId } from "@/lib/ids";

export function SlipForm({ habitId, today }: { habitId: string; today: string }) {
  const router = useRouter();
  const [id, setId] = useState(() => newId());
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [trigger, setTrigger] = useState("");
  const [mood, setMood] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const response = await fetch("/api/habits/slip", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, habitId, date, note, trigger, mood }),
    }).catch(() => null);
    setPending(false);

    if (!response?.ok) {
      const body = await response?.json().catch(() => null);
      setError(body?.error ?? "That slip did not save. Check your connection and try again.");
      return;
    }

    setId(newId());
    setNote("");
    setTrigger("");
    setMood("");
    router.refresh();
  }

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
      {error ? <p role="alert" className="text-sm text-critical">{error}</p> : null}
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Saving…" : "Log slip"}
      </Button>
    </form>
  );
}
