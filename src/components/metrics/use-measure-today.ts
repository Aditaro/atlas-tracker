"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";

export function useMeasureToday({ id, today, value }: { id: string; today: string; value: number | null }) {
  const { act, error, pending } = useAct();
  const [text, setText] = useState(value === null ? "" : String(value));
  const n = Number(text);
  /** A real number, and not the one already saved. */
  const changed = text.trim() !== "" && Number.isFinite(n) && n !== value;
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (changed) void act(`/api/metrics/${id}/points`, "POST", { points: [{ date: today, value: n }] });
  }
  return { text, setText, changed, error, pending, submit };
}
