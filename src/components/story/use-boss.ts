"use client";

import { useQuery } from "@tanstack/react-query";
import { useStrikes } from "@/components/today/use-duel";
import { todayHabitsKey, type TodayPayload } from "@/components/today/use-habits-card";
import type { DateString } from "@/lib/dates";
import { damage, habitShare, type Fight } from "@/lib/story/rules";

/** The boss as it stands this minute: what is left after today's habits, read from what the habits card keeps. */
export function useBoss({ initial, others, fight, today, userId }: { initial: TodayPayload; others: number; fight: Fight; today: DateString; userId: string }) {
  const { data } = useQuery<TodayPayload>({ queryKey: todayHabitsKey(userId, today), initialData: initial, enabled: false });
  const done = damage({ habits: habitShare(data.habits), others, logged: others > 0 || data.habits.some((h) => h.value > 0) });
  const left = Math.max(0, fight.before - done);
  return { left, strikes: useStrikes(left) };
}
