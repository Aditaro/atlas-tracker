"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS, useAct } from "@/components/ui/form";

/** One number box for a measure's reading today. Saving again the same day replaces it. */
export function MeasureToday({ id, name, unit, today, value }: { id: string; name: string; unit: string | null; today: string; value: number | null }) {
  const { act, error, pending } = useAct();
  const [text, setText] = useState(value === null ? "" : String(value));
  const n = Number(text);
  const valid = text.trim() !== "" && Number.isFinite(n);
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) void act(`/api/metrics/${id}/points`, "POST", { points: [{ date: today, value: n }] });
      }}
    >
      <span className="w-28 shrink-0"><input
        inputMode="decimal"
        aria-label={`${name} today${unit ? ` (${unit})` : ""}`}
        placeholder="Today"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={`${INPUT_CLASS} mt-0`}
      /></span>
      <Button type="submit" variant="primary" className="h-11" aria-label={`Save ${name}`} disabled={!valid || pending}>{pending ? "Saving…" : "Save"}</Button>
      <FormError error={error} />
    </form>
  );
}
