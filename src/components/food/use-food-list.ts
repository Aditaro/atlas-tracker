"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { writeJson } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import { describeFood } from "@/lib/nutrition/shared";
import type { FoodRow } from "@/lib/queries/nutrition";

/** Searching your foods, and logging an amount of one. */
export function useFoodList({ foods, date, logging }: { foods: FoodRow[]; date: string; logging: boolean }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<FoodRow | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);

  const log = useMutation({
    mutationFn: (vars: { food: FoodRow; amount: number }) =>
      writeJson("/api/food/entries", "POST", { id: newId(), foodId: vars.food.id, date, amount: vars.amount }, "Could not log that"),
    onSuccess: () => {
      setOpen(null);
      router.push("/food/log");
      router.refresh();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const visible = search.trim()
    ? foods.filter((food) =>
        describeFood(food).toLowerCase().includes(search.trim().toLowerCase()),
      )
    : foods;

  /** Asks how much when logging, otherwise goes to the food's own page. */
  function choose(food: FoodRow) {
    if (!logging) {
      router.push(`/food/foods/${food.id}`);
      return;
    }
    setOpen(food);
    setAmount(String(food.servingSize));
    setError(null);
  }

  return { search, setSearch, visible, open, choose, close: () => setOpen(null), amount, setAmount, log: log.mutate, pending: log.isPending, error };
}
