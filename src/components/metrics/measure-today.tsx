"use client";

import { Check } from "lucide-react";
import { useMeasureToday } from "@/components/metrics/use-measure-today";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { cn } from "@/lib/cn";

/** One number box for a measure's reading today. Save shows up inside it once there is something new to save. */
export function MeasureToday({ id, name, unit, today, value }: { id: string; name: string; unit: string | null; today: string; value: number | null }) {
  const { text, setText, changed, error, pending, submit } = useMeasureToday({ id, today, value });
  return (
    <form className="w-28 shrink-0" onSubmit={submit}>
      <span className="relative block">
        <input
          inputMode="decimal"
          aria-label={`${name} today${unit ? ` (${unit})` : ""}`}
          placeholder="Today"
          autoComplete="off"
          value={text}
          data-numeric
          onChange={(e) => setText(e.target.value)}
          className={cn(INPUT_CLASS, "mt-0 text-base font-medium", changed && "pr-12")}
        />
        {changed ? <Button type="submit" variant="primary" size="icon" className="absolute inset-y-0 right-0" aria-label={`Save ${name}`} disabled={pending}><Check className="size-5" aria-hidden /></Button> : null}
      </span>
      <FormError error={error} />
    </form>
  );
}
