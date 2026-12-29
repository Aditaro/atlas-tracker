"use client";

import type { ReactNode } from "react";
import { useRecipeForm } from "@/components/food/use-recipe-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import type { RecipeRow } from "@/lib/queries/recipes";
import { cn } from "@/lib/cn";

/** One form for creating and editing a recipe. */

const INPUT = cn(INPUT_CLASS, "text-base"), TEXTAREA = cn(INPUT, "h-auto py-2 leading-relaxed");

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-text-secondary">{label}{children}</label>;
}

export function RecipeForm({ recipe }: { recipe?: RecipeRow }) {
  const { values, set, onSubmit, pending, error } = useRecipeForm(recipe);

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-3">
      <Card className="space-y-3">
        <Field label="Name">
          <input required autoFocus value={values.name} onChange={(e) => set("name", e.target.value)} className={INPUT} />
        </Field>
        <Field label="Ingredients, one per line">
          <textarea rows={6} value={values.ingredients} onChange={(e) => set("ingredients", e.target.value)} className={TEXTAREA} />
        </Field>
        <Field label="Method, one step per line">
          <textarea rows={6} value={values.method} onChange={(e) => set("method", e.target.value)} className={TEXTAREA} />
        </Field>
      </Card>

      <Card className="py-1">
        <details onInvalidCapture={(e) => { e.currentTarget.open = true; }}>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-text-secondary">More</summary>
          <div className="space-y-3 pt-1 pb-3">
            <Field label="Link to the original recipe">
              <input type="url" value={values.link} onChange={(e) => set("link", e.target.value)} placeholder="https://" className={INPUT} />
            </Field>
            <Field label="Tags, comma separated">
              <input value={values.tags} onChange={(e) => set("tags", e.target.value)} placeholder="dinner, quick" className={INPUT} />
            </Field>
            <div className="grid grid-cols-2 items-end gap-3">
              <Field label="Servings">
                <input type="number" inputMode="numeric" min={1} max={100} step={1} value={values.servings} onChange={(e) => set("servings", e.target.value)} className={INPUT} />
              </Field>
              <Field label="Minutes to make">
                <input type="number" inputMode="numeric" min={1} max={2880} step={1} value={values.minutes} onChange={(e) => set("minutes", e.target.value)} className={INPUT} />
              </Field>
              <Field label="Calories per serving (kcal)">
                <input type="number" inputMode="decimal" min={0} step="any" value={values.kcal} onChange={(e) => set("kcal", e.target.value)} className={INPUT} />
              </Field>
              <Field label="Protein per serving (g)">
                <input type="number" inputMode="decimal" min={0} step="any" value={values.proteinG} onChange={(e) => set("proteinG", e.target.value)} className={INPUT} />
              </Field>
              <Field label="Carbs per serving (g)">
                <input type="number" inputMode="decimal" min={0} step="any" value={values.carbsG} onChange={(e) => set("carbsG", e.target.value)} className={INPUT} />
              </Field>
              <Field label="Fat per serving (g)">
                <input type="number" inputMode="decimal" min={0} step="any" value={values.fatG} onChange={(e) => set("fatG", e.target.value)} className={INPUT} />
              </Field>
            </div>
            <label className="flex items-center gap-3 text-sm font-medium text-text-secondary">
              <input type="checkbox" checked={values.favourite} onChange={(e) => set("favourite", e.target.checked)} className="size-5" />
              Favourite
            </label>
          </div>
        </details>
      </Card>

      <FormError error={error} />
      <Button type="submit" variant="primary" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save recipe"}
      </Button>
    </form>
  );
}
