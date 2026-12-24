"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { HabitRow, type HabitRowData } from "@/components/today/habit-row";
import { Quote } from "@/components/ui/quote";
import { StarBurst } from "@/components/ui/star-burst";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { MODULES } from "@/config/modules";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import { titleFor, type Progress } from "@/lib/progress";
import {
  getQueuedHabitLogCount,
  onOfflineOutboxChange,
  saveHabitLog,
} from "@/lib/offline-outbox-client";

export type TodayPayload = { habits: HabitRowData[]; progression: Pick<Progress, "level" | "freeDays"> };

export const todayHabitsKey = (userId: string, date: string) => ["habits", "today", userId, date] as const;

/**
 * Habits for today, tappable.
 *
 * Server-rendered data seeds the cache, so the first paint has no spinner and
 * persistence remains partitioned by user and local date. Toggling applies
 * optimistically — checking off a habit has to feel
 * instant, and it's the single most repeated action in the app.
 */
export function HabitsCard({
  initial,
  today,
  userId,
  hide,
}: {
  initial: TodayPayload;
  today: string;
  userId: string;
  /** `habit:<id>` for each one not to show here. */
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
    queryFn: async (): Promise<TodayPayload> => {
      const response = await fetch("/api/habits/today");
      if (!response.ok) throw new Error("Could not load habits");
      return response.json();
    },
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

  return (
    <Card>
        <CardHeader
          title="Habits"
          icon={MODULES.habits.icon}
          accent="habits"
          action={
            habits.length > 0 ? (
              <div className="flex items-center gap-2">
                <span className={`relative text-xs ${remaining === 0 ? "font-medium text-spark" : "text-text-muted"}`}>
                  {counted.length === 0 ? "Resting today" : remaining === 0 ? "All done today" : `${counted.length - remaining} of ${counted.length}`}
                  <StarBurst play={celebrate} />
                </span>
                <Link href="/habits" className="text-xs text-accent hover:underline">Open</Link>
              </div>
            ) : null
          }
        />

        {habits.length === 0 ? (
          <EmptyState
            message="No habits yet. Pick one thing you want to do more often."
            action={
              <Link
                href="/habits/new"
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                {MODULES.habits.emptyAction}
              </Link>
            }
          />
        ) : (
          <div className="-mx-1">
            {ordered.map((habit) => (
              <HabitRow
                key={habit.id}
                data={habit}
                onSave={(value) => {
                  const finishes = habit.progress < 1 && value >= (habit.targetValue ?? 1);
                  const all = finishes && remaining === 1;
                  setCheer(all ? "done" : null);
                  if (all) setCelebrate((n) => n + 1);
                  else if (value > 0) navigator.vibrate?.(10);
                  toggle.mutate({ habit, value });
                }}
                onRest={(on) => rest.mutate({ habitId: habit.id, rest: on })}
              />
            ))}
          </div>
        )}

      {remaining > 1 && habits.every((h) => h.progress === 0 && !h.resting) ? (
        <button type="button" disabled={rest.isPending} onClick={() => rest.mutate({ rest: true })} className="mt-1 min-h-11 px-1 text-xs text-text-muted underline">Day off? Rest them all</button>
      ) : null}
      {reached ? (
        <div role="status" className="pop-in relative mt-2 flex items-center justify-between gap-3 rounded-lg bg-spark/15 p-3 text-sm">
          <StarBurst play={reached} big />
          <span><strong className="font-semibold">Level {reached}, {titleFor(reached)}.</strong> You earned a free day.
            <Quote mood="level" seed={`${reached}`} className="mt-1" />
          </span>
          <Link href="/levels" className="shrink-0 text-accent hover:underline">See</Link>
        </div>
      ) : cheer ? <div role="status"><Quote mood={cheer} seed={today} className="mt-2 px-1" /></div> : null}
      {toggle.isError || rest.isError ? (
        <p role="alert" className="mt-2 px-1 text-xs text-critical">
          That didn&apos;t save. Check your connection and tap again.
        </p>
      ) : null}
      {queuedChanges > 0 ? (
        <p className="mt-2 px-1 text-xs text-text-muted" role="status">
          {queuedChanges} habit {queuedChanges === 1 ? "change" : "changes"} waiting to sync.
        </p>
      ) : null}
    </Card>
  );
}
