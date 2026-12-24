"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import type { NutrientKey, Targets } from "@/lib/nutrition/macros";

/** The targets being set, and saving them all at once. */
export function useTargetsForm(initial: Targets) {
  const router = useRouter();
  const [values, setValues] = useState<Targets>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setTarget = (key: NutrientKey, next: number | null) =>
    setValues((current) => ({ ...current, [key]: next }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await jsonRequest("/api/food/targets", "PUT", values);

    if (response.ok) {
      router.push("/food/log");
      router.refresh();
      return;
    }
    setError(response.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return { values, setTarget, save, pending, error };
}
