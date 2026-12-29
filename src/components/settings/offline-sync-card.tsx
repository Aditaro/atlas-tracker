"use client";

import { RefreshCw } from "lucide-react";
import { useOfflineSync } from "@/components/settings/use-offline-sync";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";

/**
 * The visible control for the intentionally narrow offline-write slice. Keep
 * it in Settings rather than global navigation: this is reassurance and
 * recovery, not a dashboard metric the user needs to think about every day.
 */
export function OfflineSyncCard({ userId }: { userId: string }) {
  const { queued, syncing, message, retry } = useOfflineSync(userId);
  const hasQueued = (queued ?? 0) > 0;
  return (
    <section aria-label="Sync" className="space-y-3">
      <CardHeader title="Sync" />
      {queued === null ? (
        <p className="text-sm text-text-muted">Checking pending changes…</p>
      ) : hasQueued ? (
        <p className="text-sm text-text-secondary">
          {queued} habit {queued === 1 ? "change is" : "changes are"} saved on this device and waiting to sync.
        </p>
      ) : (
        <p className="text-sm text-text-secondary">No habit changes are waiting to sync.</p>
      )}
      <p className="text-[0.8125rem] text-text-muted">
        Only Today habit check-ins can queue offline today. Other changes still need a connection.
      </p>
      <div className="flex items-center gap-3">
        <Button type="button" size="sm" variant="surface" onClick={retry} disabled={syncing || !hasQueued}>
          <RefreshCw className={syncing ? "size-4 animate-spin" : "size-4"} />
          {syncing ? "Syncing…" : "Retry sync"}
        </Button>
        {message ? <p className="text-[0.8125rem] text-text-muted" role="status">{message}</p> : null}
      </div>
    </section>
  );
}
