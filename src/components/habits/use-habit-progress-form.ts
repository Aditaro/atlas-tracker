"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";

export function useHabitProgressForm({ habitId, today, initialValue }: { habitId: string; today: string; initialValue: number }) {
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
    const r = await jsonRequest("/api/habits/log", "POST", { habitId, date: today, value: amount, logId: newId() });
    setSaving(false);
    if (!r.ok) {
      setError(r.body?.error ?? "That amount did not save. Check your connection and try again.");
      return;
    }
    router.refresh();
  }

  return { value, setValue, saving, error, submit };
}
