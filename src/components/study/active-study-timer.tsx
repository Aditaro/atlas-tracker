"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { StudyTimer, type StudyTimerChangeReason } from "@/components/study/study-timer";
import { Quote } from "@/components/ui/quote";
import type { ActiveStudySession } from "@/lib/queries/study";
import type { LiveTimer } from "@/lib/study-timer";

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
export function ActiveStudyTimer({ session }: { session: ActiveStudySession }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const inFlight = useRef(false);
  const live = useMemo(() => initialLiveState(session), [session]);

  async function action(body: object) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    const response = await fetch(`/api/study/sessions/${session.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setSaving(false);
    inFlight.current = false;
    if (response?.ok) {
      router.refresh();
    } else {
      const body = await response?.json().catch(() => null);
      setError(body?.error ?? "That timer change did not save. Refresh to restore the saved state.");
      setResetKey((value) => value + 1);
      router.refresh();
    }
  }

  function onLiveStateChange(_next: LiveTimer, reason: StudyTimerChangeReason) {
    if (reason === "pause") void action({ action: "pause" });
    if (reason === "resume") void action({ action: "resume" });
    if (reason === "add-time") void action({ action: "add_time", seconds: 300 });
    if (reason === "advance") void action({ action: "advance" });
  }

  return <div className="mt-4 space-y-2"><Quote mood="going" seed={session.id} className="text-center" /><StudyTimer key={`${session.id}:${resetKey}`} plan={session.plan} initialLiveState={live} intention={session.intention} note={session.notes} controlsDisabled={saving} onLiveStateChange={onLiveStateChange} onFinish={(_snapshot, reason) => void action(reason === "completed" ? { action: "advance" } : { action: "finish", early: true })} />{saving ? <p className="text-center text-xs text-text-muted">Saving timer state…</p> : null}{error ? <p className="text-center text-xs text-critical" role="alert">{error}</p> : null}</div>;
}
