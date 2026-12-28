"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { MediaCardRow } from "@/components/media/media-grid";
import { jsonRequest } from "@/lib/api-client";

/** "One more" on a title: the number moves at once and the save catches up. */
export function useMediaCounts() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const wanted = useRef<Record<string, { count: number; saved: number; sending: boolean }>>({});

  async function next(item: MediaCardRow) {
    // Tapping fast must end on the last number, so each title sends one request at a time, always its newest count.
    const w = (wanted.current[item.id] ??= { count: item.done, saved: item.done, sending: false });
    w.count++;
    setCounts((c) => ({ ...c, [item.id]: w.count }));
    navigator.vibrate?.(10);
    if (w.sending) return;
    w.sending = true;
    while (w.saved < w.count) {
      const done = w.count;
      const finished = item.total !== null && done >= item.total;
      const res = await jsonRequest(`/api/media/${item.id}`, "PATCH", { done, ...(finished ? { status: "completed" } : item.status === "planned" ? { status: "in_progress" } : {}) }, false);
      if (!res.ok) {
        w.count = w.saved;
        setCounts((c) => ({ ...c, [item.id]: w.saved }));
        setError(`${item.title} didn't save. It's back to ${w.saved}, so tap again.`);
        break;
      }
      w.saved = done;
      setError(null);
    }
    w.sending = false;
    router.refresh();
  }

  return { counts, error, next };
}
