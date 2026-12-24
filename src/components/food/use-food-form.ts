"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import type { FoodInput } from "@/lib/nutrition/shared";

export type FoodFormValues = FoodInput & { id?: string };

const BLANK: FoodFormValues = {
  name: "",
  brand: null,
  servingSize: 100,
  servingUnit: "g",
  kcal: 0,
  proteinG: null,
  carbsG: null,
  fatG: null,
  fibreG: null,
  sugarG: null,
  notes: null,
};

/**
 * What the food form holds, and saving it.
 *
 * The id is generated here and sent with the request, so a retry — or a queued
 * write replayed later — lands on the same row instead of creating a second
 * copy. Same contract as HabitForm.
 */
export function useFoodForm(initial: FoodFormValues | undefined, returnTo: string) {
  const router = useRouter();
  const editing = Boolean(initial?.id);

  const [values, setValues] = useState<FoodFormValues>(initial ?? BLANK);
  const [id] = useState(() => initial?.id ?? newId());
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = <K extends keyof FoodFormValues>(key: K, value: FoodFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await jsonRequest(
      editing ? `/api/food/foods/${id}` : "/api/food/foods",
      editing ? "PATCH" : "POST",
      { ...values, id },
    );

    if (response.ok) {
      router.push(returnTo);
      router.refresh();
      return;
    }

    setError(response.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return { editing, values, set, error, pending, onSubmit };
}
