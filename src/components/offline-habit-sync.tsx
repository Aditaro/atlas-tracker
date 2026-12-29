"use client";

import { useEffect } from "react";
import { useFresh } from "@/components/use-fresh";
import { flushQueuedHabitLogs } from "@/lib/offline-outbox-client";

/**
 * Best-effort foreground delivery for the first offline-write slice.
 * Background Sync may not exist or may be delayed, so online and app-open
 * events are the correctness path. The queue is intentionally habit-only.
 */
export function OfflineHabitSync({ userId }: { userId: string }) {
  useFresh();
  useEffect(() => {
    const flush = () => {
      void flushQueuedHabitLogs(userId);
    };

    flush();
    window.addEventListener("online", flush);
    window.addEventListener("focus", flush);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") flush();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("online", flush);
      window.removeEventListener("focus", flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [userId]);

  return null;
}
