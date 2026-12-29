"use client";

import { useState } from "react";
import { useTargetsForm } from "@/components/food/use-targets-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError } from "@/components/ui/form";
import { LOCALE } from "@/lib/dates";
import {
  NUTRIENT_LABEL,
  NUTRIENT_UNIT,
  NUTRIENTS,
  type NutrientKey,
  type Targets,
} from "@/lib/nutrition/macros";

/**
 * What you're aiming at, set against what you've actually been doing.
 *
 * Every field shows your own recent average beside it, and offers it as the
 * starting point. That is deliberate and it is the whole design of this
 * screen: a target is only useful as a change from where you are, and "you've
 * averaged 2,180" is a fact about you where "recommended 2,000" is a fact
 * about nobody.
 *
 * Every field is optional. Tracking something without aiming at it is a
 * legitimate way to use this — you might care about protein and simply want to
 * see the rest.
 */
export function TargetsForm({
  initial,
  averages,
  incomplete,
  daysLogged,
}: {
  initial: Targets;
  averages: Partial<Record<NutrientKey, number>>;
  /** Fields where some logged food had no figure — the average is a floor. */
  incomplete: Partial<Record<NutrientKey, boolean>>;
  daysLogged: number;
}) {
  const { values, setTarget, save, pending, error } = useTargetsForm(initial);

  return (
    <form onSubmit={save} className="mt-4 space-y-3">
      <Card className="space-y-5">
        {NUTRIENTS.map((key) => (
          <TargetField
            key={key}
            nutrient={key}
            value={values[key] ?? null}
            average={averages[key] ?? null}
            incomplete={incomplete[key] ?? false}
            daysLogged={daysLogged}
            onChange={(next) => setTarget(key, next)}
          />
        ))}
      </Card>

      <p className="text-[0.8125rem] text-text-muted">Leave one blank to keep count of it without aiming at a number.</p>
      <FormError error={error} />

      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Save goals"}
      </Button>

    </form>
  );
}

function TargetField({
  nutrient,
  value,
  average,
  incomplete,
  daysLogged,
  onChange,
}: {
  nutrient: NutrientKey;
  value: number | null;
  average: number | null;
  incomplete: boolean;
  daysLogged: number;
  onChange: (value: number | null) => void;
}) {
  // A string draft while typing, so a decimal survives the keystroke that
  // makes it one. Same reason as the food form and the set row.
  const [draft, setDraft] = useState(value == null ? "" : String(value));
  const [lastValue, setLastValue] = useState(value);
  if (lastValue !== value) {
    setLastValue(value);
    setDraft(value == null ? "" : String(value));
  }

  const commit = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === "") return onChange(null);
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0) onChange(parsed);
    else setDraft(value == null ? "" : String(value));
  };

  const hasAverage = average != null && average > 0 && daysLogged > 0;

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{NUTRIENT_LABEL[nutrient]}</span>
        <span className="text-xs text-text-muted">{NUTRIENT_UNIT[nutrient]}</span>
      </div>

      <input
        inputMode="decimal"
        value={draft}
        aria-label={`${NUTRIENT_LABEL[nutrient]} target`}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        data-numeric
        className="h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-lg font-medium"
      />

      {/*
        An average built from days that were themselves floors is a floor.
        Offering it as a one-tap target without saying so would turn an
        under-count into the number you aim at, the same mistake the day
        screen goes out of its way not to make.
      */}
      {hasAverage && !incomplete ? (
        <button
          type="button"
          onClick={() => {
            const rounded = Math.round(average);
            setDraft(String(rounded));
            onChange(rounded);
          }}
          className="flex min-h-11 items-center text-left text-[0.8125rem] text-text-secondary underline underline-offset-4"
        >
          Use {Math.round(average).toLocaleString(LOCALE)}, your average over {daysLogged} {daysLogged === 1 ? "day" : "days"}
        </button>
      ) : hasAverage ? (
        <p className="mt-1 text-[0.8125rem] text-text-muted">You average at least {Math.round(average).toLocaleString(LOCALE)}. Some foods you logged don&apos;t list it, so it may be more.</p>
      ) : null}
    </div>
  );
}
