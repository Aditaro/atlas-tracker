"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import type { RecipeRow } from "@/lib/queries/recipes";
import { cn } from "@/lib/cn";

/** One form for creating and editing a recipe. Same id-in-the-body contract as the food form. */

const TEXTAREA = cn(INPUT_CLASS, "h-auto py-2");

type Draft = {
  name: string;
  ingredients: string;
  method: string;
  link: string;
  tags: string;
  servings: string;
  minutes: string;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  favourite: boolean;
};

const str = (value: number | null) => (value == null ? "" : String(value));
const num = (raw: string) => (raw.trim() === "" ? null : Number(raw));

function draftFrom(recipe?: RecipeRow): Draft {
  if (!recipe) {
    return { name: "", ingredients: "", method: "", link: "", tags: "", servings: "", minutes: "", kcal: "", proteinG: "", carbsG: "", fatG: "", favourite: false };
  }
  return {
    name: recipe.name,
    ingredients: recipe.ingredients,
    method: recipe.method,
    link: recipe.link ?? "",
    tags: recipe.tags.join(", "),
    servings: str(recipe.servings),
    minutes: str(recipe.minutes),
    kcal: str(recipe.kcal),
    proteinG: str(recipe.proteinG),
    carbsG: str(recipe.carbsG),
    fatG: str(recipe.fatG),
    favourite: recipe.favourite,
  };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-text-secondary">{label}{children}</label>;
}

export function RecipeForm({ recipe }: { recipe?: RecipeRow }) {
  const router = useRouter();
  const [id] = useState(() => recipe?.id ?? newId());
  const [values, setValues] = useState<Draft>(() => draftFrom(recipe));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // A ref, not state, so two taps in one frame can't both send the save.
  const inFlight = useRef(false);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setValues((current) => ({ ...current, [key]: value }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);

    const body = {
      id,
      name: values.name,
      ingredients: values.ingredients,
      method: values.method,
      link: values.link.trim() || null,
      tags: values.tags.split(","),
      servings: num(values.servings),
      minutes: num(values.minutes),
      kcal: num(values.kcal),
      proteinG: num(values.proteinG),
      carbsG: num(values.carbsG),
      fatG: num(values.fatG),
      favourite: values.favourite,
    };
    const response = await jsonRequest(recipe ? `/api/food/recipes/${id}` : "/api/food/recipes", recipe ? "PATCH" : "POST", body);

    if (response.ok) {
      // Stay locked while the page changes, so a second tap can't save again.
      router.push(`/food/recipes/${id}`);
      router.refresh();
      return;
    }
    inFlight.current = false;
    setPending(false);
    setError("That didn't save. Check the form and try again.");
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-3">
      <Card className="space-y-3">
        <Field label="Name">
          <input required autoFocus value={values.name} onChange={(e) => set("name", e.target.value)} className={INPUT_CLASS} />
        </Field>
        <Field label="Ingredients, one per line">
          <textarea rows={6} value={values.ingredients} onChange={(e) => set("ingredients", e.target.value)} className={TEXTAREA} />
        </Field>
        <Field label="Method, one step per line">
          <textarea rows={6} value={values.method} onChange={(e) => set("method", e.target.value)} className={TEXTAREA} />
        </Field>
      </Card>

      <Card>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-text-secondary">More</summary>
          <div className="mt-3 space-y-3">
            <Field label="Link to the original recipe">
              <input type="url" value={values.link} onChange={(e) => set("link", e.target.value)} placeholder="https://" className={INPUT_CLASS} />
            </Field>
            <Field label="Tags, comma separated">
              <input value={values.tags} onChange={(e) => set("tags", e.target.value)} placeholder="dinner, quick" className={INPUT_CLASS} />
            </Field>
            <Field label="Servings">
              <input type="number" inputMode="numeric" min={1} max={100} step={1} value={values.servings} onChange={(e) => set("servings", e.target.value)} className={INPUT_CLASS} />
            </Field>
            <Field label="Minutes to make">
              <input type="number" inputMode="numeric" min={1} max={2880} step={1} value={values.minutes} onChange={(e) => set("minutes", e.target.value)} className={INPUT_CLASS} />
            </Field>
            <Field label="Calories per serving (kcal)">
              <input type="number" inputMode="decimal" min={0} step="any" value={values.kcal} onChange={(e) => set("kcal", e.target.value)} className={INPUT_CLASS} />
            </Field>
            <Field label="Protein per serving (g)">
              <input type="number" inputMode="decimal" min={0} step="any" value={values.proteinG} onChange={(e) => set("proteinG", e.target.value)} className={INPUT_CLASS} />
            </Field>
            <Field label="Carbs per serving (g)">
              <input type="number" inputMode="decimal" min={0} step="any" value={values.carbsG} onChange={(e) => set("carbsG", e.target.value)} className={INPUT_CLASS} />
            </Field>
            <Field label="Fat per serving (g)">
              <input type="number" inputMode="decimal" min={0} step="any" value={values.fatG} onChange={(e) => set("fatG", e.target.value)} className={INPUT_CLASS} />
            </Field>
            <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-text-secondary">
              <input type="checkbox" checked={values.favourite} onChange={(e) => set("favourite", e.target.checked)} className="size-5" />
              Favourite
            </label>
          </div>
        </details>
      </Card>

      <FormError error={error} />
      <Button type="submit" variant="primary" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving..." : "Save recipe"}
      </Button>
    </form>
  );
}
