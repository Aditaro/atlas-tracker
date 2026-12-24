"use client";

import { Cloud, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import {
  flushQueuedHabitLogs,
  getQueuedHabitLogCount,
  onOfflineOutboxChange,
} from "@/lib/offline-outbox-client";

/**
 * The visible control for the intentionally narrow offline-write slice. Keep
 * it in Settings rather than global navigation: this is reassurance and
 * recovery, not a dashboard metric the user needs to think about every day.
 */
export function OfflineSyncCard({ userId }: { userId: string }) {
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

  const hasQueued = (queued ?? 0) > 0;
  return (
    <Card className="mt-4 space-y-3">
      <CardHeader title="Sync" icon={Cloud} />
      {queued === null ? (
        <p className="text-sm text-text-muted">Checking pending changes…</p>
      ) : hasQueued ? (
        <p className="text-sm text-text-secondary">
          {queued} habit {queued === 1 ? "change is" : "changes are"} saved on this device and waiting to sync.
        </p>
      ) : (
        <p className="text-sm text-text-secondary">No habit changes are waiting to sync.</p>
      )}
      <p className="text-xs text-text-muted">
        Only Today habit check-ins can queue offline today. Other changes still need a connection.
      </p>
      <div className="flex items-center gap-3">
        <Button type="button" size="sm" variant="surface" onClick={retry} disabled={syncing || !hasQueued}>
          <RefreshCw className={syncing ? "size-4 animate-spin" : "size-4"} />
          {syncing ? "Syncing…" : "Retry sync"}
        </Button>
        {message ? <p className="text-xs text-text-muted" role="status">{message}</p> : null}
      </div>
    </Card>
  );
}
