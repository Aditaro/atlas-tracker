"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import type { RecipeRow } from "@/lib/queries/recipes";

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

/** What the recipe form holds, and saving it. Same id-in-the-body contract as the food form. */
export function useRecipeForm(recipe?: RecipeRow) {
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

  return { values, set, onSubmit, pending, error };
}
