"use client";

import { useMeasureToday } from "@/components/metrics/use-measure-today";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

/** One number box for a measure's reading today. Saving again the same day replaces it. */
export function MeasureToday({ id, name, unit, today, value }: { id: string; name: string; unit: string | null; today: string; value: number | null }) {
  const { text, setText, valid, error, pending, submit } = useMeasureToday({ id, today, value });
  return (
    <form className="flex w-40 shrink-0 flex-wrap items-center justify-end gap-2 min-[400px]:w-50" onSubmit={submit}>
      <span className="w-20 shrink-0 min-[400px]:w-28"><input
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
