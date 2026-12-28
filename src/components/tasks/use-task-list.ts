"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { jsonRequest } from "@/lib/api-client";
import type { TaskRow } from "@/lib/queries/tasks";
import { bucketTasks } from "@/lib/tasks/grouping";

/**
 * Ticking is optimistic: the row strikes through the instant you tap, before
 * the request lands. A checkbox that waits on a round trip is a checkbox you
 * tap twice — and on a repeating task, tapping twice used to be how you got
 * two copies of next week.
 */
export function useTaskList(tasks: TaskRow[], today: string) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  /** Ids the server hasn't confirmed yet, so the row can lead the response. */
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);

  async function complete(id: string) {
    setTicked((current) => new Set(current).add(id));
    setFailed(null);

    const r = await jsonRequest(`/api/tasks/${id}/complete`, "POST", undefined, false);

    if (!r.ok) {
      // Put it back. A task that looks done and isn't is the worst outcome
      // here — you stop thinking about it.
      setTicked((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      setFailed("That didn't save. Check your connection.");
      return;
    }

    startTransition(() => router.refresh());
  }

  return { buckets: bucketTasks(tasks.filter((task) => !ticked.has(task.id)), today), failed, complete };
}
