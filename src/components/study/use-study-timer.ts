"use client";

import { useEffect, useRef, useState } from "react";
import type { StudyTimerProps } from "@/components/study/study-timer";
import { useTimerAlerts } from "@/components/study/use-timer-alerts";
import { timerAlertCopy } from "@/lib/study-alerts";
import {
  addTimerSeconds,
  advanceTimer,
  pauseTimer,
  resumeTimer,
  snapshotTimer,
  type LiveTimer,
} from "@/lib/study-timer";

export type StudyTimerChangeReason =
  | "pause"
  | "resume"
  | "add-time"
  | "advance"
  | "finish";
export type StudyTimerFinishReason = "completed" | "ended-early";

function finishLiveState(timer: LiveTimer): LiveTimer {
  return { ...timer, state: "finished", endsAtMs: null, phaseDurationMs: null, pausedRemainingMs: null };
}

function liveStatesEqual(left: LiveTimer, right: LiveTimer): boolean {
  return left.phaseIndex === right.phaseIndex &&
    left.state === right.state &&
    left.startedAtMs === right.startedAtMs &&
    left.endsAtMs === right.endsAtMs &&
    left.phaseDurationMs === right.phaseDurationMs &&
    left.elapsedBeforeCurrentMs === right.elapsedBeforeCurrentMs &&
    left.pausedRemainingMs === right.pausedRemainingMs;
}

/**
 * The clock is derived from `endsAtMs`, so the interval only refreshes the
 * view; it cannot make time drift. The owner receives writes only for
 * deliberate controls, never every second, which keeps phone wake-ups and
 * database traffic low.
 */
export function useStudyTimer({ plan, initialLiveState, onLiveStateChange, onFinish }: Pick<StudyTimerProps, "plan" | "initialLiveState" | "onLiveStateChange" | "onFinish">) {
  const [liveState, setLiveState] = useState(initialLiveState);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastInitialState = useRef(initialLiveState);
  const alertedCompletion = useRef<string | null>(null);
  const alerts = useTimerAlerts();
  const snapshot = snapshotTimer(liveState, plan, nowMs);
  const completedPhaseKey = `${liveState.phaseIndex}:${liveState.endsAtMs}`;

  // Resync after returning from the background. While visible, one update per
  // second is enough for a seconds display and gentler on a phone battery.
  useEffect(() => {
    const refresh = () => setNowMs(Date.now());
    refresh();
    const interval = window.setInterval(refresh, 1_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  // A server refresh may provide newly saved live state. Do not reset the
  // local timer merely because its parent re-rendered with the same value.
  useEffect(() => {
    if (liveStatesEqual(lastInitialState.current, initialLiveState)) return;
    lastInitialState.current = initialLiveState;
    setLiveState(initialLiveState);
    setNowMs(Date.now());
  }, [initialLiveState]);

  useEffect(() => {
    if (!snapshot.shouldAdvance || alertedCompletion.current === completedPhaseKey) return;
    alertedCompletion.current = completedPhaseKey;
    void alerts.notify(
      timerAlertCopy({
        kind: snapshot.phase.kind,
        isLongBreak: snapshot.phase.isLongBreak,
        hasNextPhase: Boolean(plan.phases[liveState.phaseIndex + 1]),
      }),
    );
  }, [alerts, completedPhaseKey, liveState.phaseIndex, plan.phases, snapshot]);

  function update(next: LiveTimer, reason: StudyTimerChangeReason) {
    setLiveState(next);
    setNowMs(Date.now());
    onLiveStateChange?.(next, reason);
  }

  function pauseOrResume() {
    const now = Date.now();
    update(
      liveState.state === "running" ? pauseTimer(liveState, now) : resumeTimer(liveState, now),
      liveState.state === "running" ? "pause" : "resume",
    );
  }

  function advance() {
    const next = advanceTimer(liveState, plan, Date.now());
    if (next.state === "finished") {
      setLiveState(next);
      setNowMs(Date.now());
      onFinish?.(snapshot, "completed");
    } else {
      update(next, "advance");
    }
  }

  function endEarly() {
    const next = finishLiveState(liveState);
    setLiveState(next);
    setNowMs(Date.now());
    onFinish?.(snapshot, "ended-early");
  }

  const addFiveMinutes = () => update(addTimerSeconds(liveState, 5 * 60), "add-time");

  return { state: liveState.state, nextPhase: plan.phases[liveState.phaseIndex + 1], snapshot, alerts, pauseOrResume, advance, endEarly, addFiveMinutes };
}
