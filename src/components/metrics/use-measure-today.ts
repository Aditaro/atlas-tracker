"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";

export function useMeasureToday({ id, today, value }: { id: string; today: string; value: number | null }) {
  const { act, error, pending } = useAct();
  const [text, setText] = useState(value === null ? "" : String(value));
  const n = Number(text);
  const valid = text.trim() !== "" && Number.isFinite(n);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (valid) void act(`/api/metrics/${id}/points`, "POST", { points: [{ date: today, value: n }] });
  }
  return { text, setText, valid, error, pending, submit };
}
