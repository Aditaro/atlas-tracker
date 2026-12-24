"use client";

import { useState } from "react";
import { useFoodForm, type FoodFormValues } from "@/components/food/use-food-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError } from "@/components/ui/form";
import {
  impliedKcal,
  kcalLooksWrong,
  MACROS,
  NUTRIENT_LABEL,
  type MacroKey,
} from "@/lib/nutrition/macros";

/**
 * One form for adding and editing a food.
 *
 * Every macro can be left blank. Blank means UNKNOWN, and the day view says so
 * rather than pretending the food contains none of it; forcing a zero would be
 * a number you'd later mistake for a measurement.
 */

export type { FoodFormValues };

/**
 * A numeric field that edits locally and commits on blur.
 *
 * Controlled-from-a-number is what makes a decimal unenterable: keystroke
 * "82." round-trips through `Number()` back to "82", the point vanishes, and
 * the next digit gives you 825. So the draft is a STRING while you type, and
 * only becomes a number when you leave the field. Same fix as the set row in
 * the workout logger.
 */
function NumberField({
  value,
  required,
  placeholder,
  onCommit,
}: {
  value: number | null;
  required?: boolean;
  placeholder?: string;
  onCommit: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState(value == null ? "" : String(value));

  // Resync when the value changes underneath us. React's documented
  // adjust-during-render pattern rather than an effect.
  const [lastValue, setLastValue] = useState(value);
  if (lastValue !== value) {
    setLastValue(value);
    setDraft(value == null ? "" : String(value));
  }

  return (
    <input
      required={required}
      inputMode="decimal"
      value={draft}
      placeholder={placeholder}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const raw = draft.trim();
        if (raw === "") {
          if (value !== null) onCommit(null);
          return;
        }
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed < 0) {
          setDraft(value == null ? "" : String(value));
          return;
        }
        if (parsed !== value) onCommit(parsed);
      }}
      data-numeric
      className={INPUT}
    />
  );
}

export function FoodForm({ initial, returnTo = "/food/foods" }: { initial?: FoodFormValues; returnTo?: string }) {
  const { editing, values, set, error, pending, onSubmit } = useFoodForm(initial, returnTo);

  const implied = impliedKcal(values);
  const suspicious = kcalLooksWrong(values.kcal, values);

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-3">
      <Card className="space-y-3">
        <Field label="Name">
          <input
            required
            autoFocus
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder="Chicken breast"
            className={INPUT}
          />
        </Field>

        <Field label="Brand" hint="optional">
          <input
            value={values.brand ?? ""}
            onChange={(event) => set("brand", event.target.value || null)}
            placeholder="Licious"
            className={INPUT}
          />
        </Field>

        <div className="flex gap-3">
          <Field label="Per" className="flex-1">
            <NumberField
              required
              value={values.servingSize}
              onCommit={(next) => set("servingSize", next ?? 0)}
            />
          </Field>
          <Field label="Unit" className="flex-1">
            <input
              required
              value={values.servingUnit}
              onChange={(event) => set("servingUnit", event.target.value)}
              placeholder="g"
              className={INPUT}
            />
          </Field>
        </div>
        <p className="text-xs text-text-muted">
          Enter the figures exactly as the label states them, for this amount.
        </p>
      </Card>

      <Card className="space-y-3">
        <Field label="Calories">
          <NumberField
            required
            value={values.kcal}
            onCommit={(next) => set("kcal", next ?? 0)}
          />
        </Field>

        {MACROS.map((macro) => (
          <Field
            key={macro}
            label={NUTRIENT_LABEL[macro]}
            hint="grams — leave blank if the label doesn't say"
          >
            <NumberField
              value={values[macro as MacroKey] ?? null}
              placeholder="—"
              onCommit={(next) => set(macro as MacroKey, next)}
            />
          </Field>
        ))}

        {/* A sanity check, not a correction: real labels round, and the label
            is what you ate. This only speaks up when the gap is a typo. */}
        {suspicious && implied != null ? (
          <p className="text-xs text-warn">
            The macros work out to about {Math.round(implied)} kcal, not{" "}
            {Math.round(values.kcal)}. Worth a second look — though plenty of
            real labels disagree with themselves.
          </p>
        ) : null}
      </Card>

      <FormError error={error} />

      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
        {pending ? "Saving…" : editing ? "Save changes" : "Add to my foods"}
      </Button>
    </form>
  );
}

const INPUT =
  "h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none";

function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1 flex items-baseline gap-2">
        <span className="text-sm font-medium">{label}</span>
        {hint ? <span className="text-xs text-text-muted">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}
