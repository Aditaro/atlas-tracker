"use client";

import { Bell, BellRing, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { useTimerAlerts } from "@/components/study/use-timer-alerts";

type Alerts = ReturnType<typeof useTimerAlerts>;

export function TimerAlertControls({ alerts }: { alerts: Alerts }) {
  const notificationText = alerts.permission === "unsupported"
    ? "Browser alerts unavailable"
    : alerts.permission === "granted"
      ? "Browser alerts enabled"
      : alerts.permission === "denied"
        ? "Browser alerts blocked"
        : "Enable browser alerts";

  return (
    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
      <label className="inline-flex h-11 items-center gap-1.5 rounded-card bg-surface-2 px-3 text-[0.8125rem] text-text-secondary">
        {alerts.cue === "none" ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
        <span className="sr-only">Timer sound</span>
        <select
          value={alerts.cue}
          onChange={(event) => void alerts.setCue(event.target.value as "none" | "chime" | "pulse")}
          className="h-11 bg-transparent"
        >
          <option value="none">Silent</option>
          <option value="chime">Chime</option>
          <option value="pulse">Pulse</option>
        </select>
      </label>
      {alerts.cue !== "none" ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void alerts.testCue()}
        >
          Test sound
        </Button>
      ) : null}
      {alerts.permission !== "granted" ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={alerts.permission === "unsupported" || alerts.permission === "denied"}
          onClick={() => void alerts.requestNotifications()}
        >
          <Bell className="size-3.5" />
          {notificationText}
        </Button>
      ) : (
        <span className="inline-flex h-11 items-center gap-1.5 rounded-card bg-surface-2 px-3 text-[0.8125rem] text-text-secondary">
          <BellRing className="size-3.5" />
          {notificationText}
        </span>
      )}
    </div>
  );
}
