"use client";

import { useEffect, useState } from "react";
import {
  flushQueuedHabitLogs,
  getQueuedHabitLogCount,
  onOfflineOutboxChange,
} from "@/lib/offline-outbox-client";

/** How many habit check-ins are waiting on this device, and sending them again. */
export function useOfflineSync(userId: string) {
  const [queued, setQueued] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => {
      void getQueuedHabitLogCount(userId).then(setQueued);
    };
    refresh();
    return onOfflineOutboxChange(refresh);
  }, [userId]);

  async function retry() {
    setSyncing(true);
    setMessage(null);
    try {
      const result = await flushQueuedHabitLogs(userId);
      setQueued(result.remaining);
      setMessage(
        result.requiresSignIn
          ? "Sign in again before retrying sync. An invalid pending change was removed."
          : result.discarded > 0
            ? `${result.discarded} invalid habit ${result.discarded === 1 ? "change was" : "changes were"} removed.`
          : result.delivered > 0
            ? `${result.delivered} habit ${result.delivered === 1 ? "change" : "changes"} synced.`
          : result.remaining > 0
            ? "Still waiting for a connection."
            : "Everything is synced.",
      );
    } finally {
      setSyncing(false);
    }
  }

  return { queued, syncing, message, retry };
}
