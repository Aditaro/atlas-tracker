"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { HabitRowData } from "@/lib/habits-shared";
import { getJson, jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import {
  getQueuedHabitLogCount,
  onOfflineOutboxChange,
  saveHabitLog,
} from "@/lib/offline-outbox-client";
import type { Progress } from "@/lib/progress";

export type TodayPayload = { habits: HabitRowData[]; progression: Pick<Progress, "level" | "freeDays"> };

export const todayHabitsKey = (userId: string, date: string) => ["habits", "today", userId, date] as const;

/**
 * Today's habits, ticking them off and resting them.
 *
 * Server-rendered data seeds the cache, so the first paint has no spinner and
 * persistence remains partitioned by user and local date. Toggling applies
 * optimistically — checking off a habit has to feel
 * instant, and it's the single most repeated action in the app.
 */
export function useHabitsCard({
  initial,
  today,
  userId,
  hide,
}: {
  initial: TodayPayload;
  today: string;
  userId: string;
  hide?: ReadonlySet<string>;
}) {
  const queryClient = useQueryClient();
  const [queuedChanges, setQueuedChanges] = useState(0);
  const [celebrate, setCelebrate] = useState(0);
  const [reached, setReached] = useState<number | null>(null);
  const [cheer, setCheer] = useState<"done" | "rest" | null>(null);
  const queryKey = useMemo(() => todayHabitsKey(userId, today), [userId, today]);

  useEffect(() => {
    const refresh = () => {
      void getQueuedHabitLogCount(userId).then(setQueuedChanges);
    };
    refresh();
    return onOfflineOutboxChange(() => {
      refresh();
      void queryClient.invalidateQueries({ queryKey });
    });
  }, [queryClient, queryKey, userId]);

  const { data } = useQuery({
    queryKey,
    queryFn: () => getJson<TodayPayload>("/api/habits/today"),
    initialData: initial,
  });

  const toggle = useMutation({
    mutationFn: async (vars: { habit: HabitRowData; value: number }) => {
      const payload = {
        habitId: vars.habit.id,
        date: today,
        value: vars.value,
        logId: newId(),
      };
      return saveHabitLog<TodayPayload>(userId, payload);
    },

    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TodayPayload>(queryKey);

      // Only the tapped row moves. Streaks and XP are deliberately NOT guessed
      // here — they're derived server-side, and a wrong number that corrects
      // itself a moment later is worse than one that arrives a moment late.
      queryClient.setQueryData<TodayPayload>(queryKey, (old) =>
        old
          ? {
              ...old,
              habits: old.habits.map((h) =>
                h.id === vars.habit.id
                  ? { ...h, value: vars.value, progress: Math.min(1, vars.value / (h.targetValue ?? 1)) }
                  : h,
              ),
            }
          : old,
      );

      return { previous };
    },

    onError: (_error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },

    // A network failure keeps the intentional local change on screen. A
    // server response remains authoritative whenever one was received.
    onSuccess: (result) => {
      if (result.kind === "saved") {
        if (result.payload.progression.level > data.progression.level) { setReached(result.payload.progression.level); setCelebrate((n) => n + 1); }
        queryClient.setQueryData(queryKey, result.payload);
      } else {
        setQueuedChanges(result.queued);
      }
    },
  });

  const rest = useMutation({
    mutationFn: async (vars: { habitId?: string; rest: boolean }) => {
      const r = await jsonRequest("/api/habits/rest", "POST", { ...vars, from: today, to: today });
      if (!r.ok) throw new Error("Could not save the rest day");
      return r.body as TodayPayload;
    },
    onSuccess: (payload, vars) => {
      setCheer(vars.rest ? "rest" : null);
      queryClient.setQueryData(queryKey, payload);
    },
  });

  const habits = data.habits.filter((h) => !hide?.has(`habit:${h.id}`));
  const counted = habits.filter((h) => !h.resting);
  const remaining = counted.filter((h) => h.progress < 1).length;

  // Still-open first, finished ones sink. The top of a list is where you look,
  // so it should hold what still needs doing. Ties keep their configured order
  // so rows don't shuffle unpredictably as you check things off.
  const ordered = [...habits].sort(
    (a, b) => Number(a.progress >= 1 || a.resting) - Number(b.progress >= 1 || b.resting),
  );

  function save(habit: HabitRowData, value: number) {
    const finishes = habit.progress < 1 && value >= (habit.targetValue ?? 1);
    const all = finishes && remaining === 1;
    setCheer(all ? "done" : null);
    if (all) setCelebrate((n) => n + 1);
    else if (value > 0) navigator.vibrate?.(10);
    toggle.mutate({ habit, value });
  }

  return {
    habits, ordered, remaining, countedTotal: counted.length,
    celebrate, reached, cheer, queuedChanges,
    save, rest: rest.mutate, restPending: rest.isPending, failed: toggle.isError || rest.isError,
  };
}
