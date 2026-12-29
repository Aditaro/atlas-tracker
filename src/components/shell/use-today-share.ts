"use client";

import { useQuery } from "@tanstack/react-query";
import { todayHabitsKey, type TodayPayload } from "@/components/today/use-habits-card";

const todayIn = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());

/**
 * How much of today's habits is done, for the edge of the plus. Reads the copy the habit lists already keep on this
 * phone and never asks for it, so it costs a page nothing. Null until Home or the plus has been open today.
 */
export function useTodayShare(userId: string, timezone: string) {
  const { data } = useQuery<TodayPayload>({ queryKey: todayHabitsKey(userId, todayIn(timezone)), enabled: false });
  const counted = data?.habits.filter((h) => !h.resting) ?? [];
  return counted.length ? { done: counted.filter((h) => h.progress >= 1).length, all: counted.length } : null;
}
