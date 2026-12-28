"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import type { StudyTimerChangeReason, StudyTimerFinishReason } from "@/components/study/use-study-timer";
import { jsonRequest } from "@/lib/api-client";
import type { ActiveStudySession } from "@/lib/queries/study";
import type { LiveTimer, TimerSnapshot } from "@/lib/study-timer";

function initialLiveState(session: ActiveStudySession): LiveTimer {
  const phaseStartedAtMs = session.phaseStartedAt?.getTime() ?? session.startedAt.getTime();
  const phaseEndsAtMs = session.phaseEndsAt?.getTime() ?? null;
  const phaseDurationMs = phaseEndsAtMs === null
    ? null
    : session.currentPhaseElapsedSeconds * 1_000 + Math.max(0, phaseEndsAtMs - phaseStartedAtMs);
  return {
    phaseIndex: session.currentPhaseIndex,
    state: session.status,
    startedAtMs: phaseStartedAtMs,
    endsAtMs: phaseEndsAtMs,
    phaseDurationMs,
    elapsedBeforeCurrentMs: session.currentPhaseElapsedSeconds * 1_000,
    pausedRemainingMs: session.pausedRemainingSeconds === null ? null : session.pausedRemainingSeconds * 1_000,
  };
}

/** Bridges the client clock to deliberate server mutations—never one request per tick. */
export function useActiveStudyTimer(session: ActiveStudySession) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Goes up when a change fails, so the timer starts over from the saved state.
  const [resetKey, setResetKey] = useState(0);
  const inFlight = useRef(false);
  const live = useMemo(() => initialLiveState(session), [session]);

  async function action(body: object) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    const response = await jsonRequest(`/api/study/sessions/${session.id}`, "PATCH", body, false);
    setSaving(false);
    inFlight.current = false;
    if (!response.ok) {
      setError(response.body?.error ?? "That timer change did not save. Refresh to restore the saved state.");
      setResetKey((value) => value + 1);
    }
    router.refresh();
  }

  function onLiveStateChange(_next: LiveTimer, reason: StudyTimerChangeReason) {
    if (reason === "pause") void action({ action: "pause" });
    if (reason === "resume") void action({ action: "resume" });
    if (reason === "add-time") void action({ action: "add_time", seconds: 300 });
    if (reason === "advance") void action({ action: "advance" });
  }

  function onFinish(_snapshot: TimerSnapshot, reason: StudyTimerFinishReason) {
    void action(reason === "completed" ? { action: "advance" } : { action: "finish", early: true });
  }

  return { live, saving, error, resetKey, onLiveStateChange, onFinish };
}
