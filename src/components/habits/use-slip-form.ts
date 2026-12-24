"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";

export function useSlipForm({ habitId, today }: { habitId: string; today: string }) {
  const router = useRouter();
  // Kept until it saves, so a retry lands on the same slip.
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
    const r = await jsonRequest("/api/habits/slip", "POST", { id, habitId, date, note, trigger, mood });
    setPending(false);

    if (!r.ok) {
      setError(r.body?.error ?? "That slip did not save. Check your connection and try again.");
      return;
    }

    setId(newId());
    setNote("");
    setTrigger("");
    setMood("");
    router.refresh();
  }

  return { date, setDate, note, setNote, trigger, setTrigger, mood, setMood, pending, error, submit };
}
