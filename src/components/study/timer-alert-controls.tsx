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
      <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs text-[#d9deeb]">
        {alerts.cue === "none" ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
        <span className="sr-only">Timer sound</span>
        <select
          value={alerts.cue}
          onChange={(event) => void alerts.setCue(event.target.value as "none" | "chime" | "pulse")}
          className="bg-transparent outline-none"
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
          className="h-9 text-[#d9deeb] hover:bg-white/10 hover:text-white"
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
          className="h-9 text-[#d9deeb] hover:bg-white/10 hover:text-white"
        >
          <Bell className="size-3.5" />
          {notificationText}
        </Button>
      ) : (
        <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs text-[#d9deeb]">
          <BellRing className="size-3.5" />
          {notificationText}
        </span>
      )}
    </div>
  );
}
