"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { todayHabitsKey, type TodayPayload } from "@/components/today/use-habits-card";
import type { DateString } from "@/lib/dates";
import { duel } from "@/lib/duel";

/** How many times `health` has gone down since the page opened. */
export function useStrikes(health: number) {
  const [last, setLast] = useState(health), [strikes, setStrikes] = useState(0);
  if (last !== health) {
    setLast(health);
    if (health < last) setStrikes((n) => n + 1);
  }
  return strikes;
}

/** How today's opponent is doing, and how many times you've hit it since the page opened. */
export function useDuel({ initial, others, today, userId }: { initial: TodayPayload; others: number[]; today: DateString; userId: string }) {
  // Reads what the habits card keeps, so a tick lands at once. That card does the fetching.
  const { data } = useQuery<TodayPayload>({ queryKey: todayHabitsKey(userId, today), initialData: initial, enabled: false });
  const { total, left, health } = duel([...data.habits.filter((h) => !h.resting).map((h) => h.progress), ...others]);
  return { total, left, health, strikes: useStrikes(health) };
}
