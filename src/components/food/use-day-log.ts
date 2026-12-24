"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getJson, writeJson } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import type { FoodDay, FoodRow } from "@/lib/queries/nutrition";

/**
 * One day's food, logging something again and taking an entry off.
 *
 * Same contract as useHabitsCard: the server render seeds the cache so the first
 * paint has no spinner, and every write returns the recomputed day — totals
 * are never guessed on the client, because a number that corrects itself a
 * moment later is worse than one that arrives a moment late.
 */
export function useDayLog(initial: FoodDay, date: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const queryKey = ["food", "day", date] as const;
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey,
    queryFn: () => getJson<FoodDay>(`/api/food/day?date=${date}`),
    initialData: initial,
  });

  const log = useMutation({
    mutationFn: (vars: { food: FoodRow; amount: number }) =>
      writeJson<FoodDay>("/api/food/entries", "POST", { id: newId(), foodId: vars.food.id, date, amount: vars.amount }, "Could not log that"),
    onSuccess: (day) => {
      setError(null);
      queryClient.setQueryData(queryKey, day);
      router.refresh(); // the goals above count this too
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const remove = useMutation({
    mutationFn: (entryId: string) => writeJson<FoodDay>(`/api/food/entries/${entryId}`, "DELETE", undefined, "Could not remove that"),
    onSuccess: (day) => {
      queryClient.setQueryData(queryKey, day);
      router.refresh();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  return { day: data, log: log.mutate, logging: log.isPending, remove: remove.mutate, removing: remove.isPending, error };
}
