/**
 * Browser-portable timing rules for a study session.
 *
 * The timer never owns a ticking counter. A running phase has an absolute
 * `endsAtMs`, and the UI asks for a snapshot at its current clock time. That
 * is what makes backgrounding, a slow frame and a page reload unable to add
 * or lose seconds.
 */

export const STUDY_METHODS = [
  "reading",
  "practice",
  "retrieval",
  "flashcards",
  "writing",
  "other",
] as const;
export type StudyMethod = (typeof STUDY_METHODS)[number];

export type TimerPresetShape = {
  focusSeconds: number | null;
  shortBreakSeconds: number | null;
  longBreakSeconds: number | null;
  cyclesBeforeLongBreak: number | null;
  plannedFocusBlocks: number | null;
};

export type TimerPhase = {
  index: number;
  kind: "focus" | "break";
  cycle: number;
  plannedSeconds: number | null;
  isLongBreak: boolean;
};

export type TimerPlan = {
  phases: readonly TimerPhase[];
  plannedFocusSeconds: number | null;
  plannedBreakSeconds: number | null;
};

/** A finite preset's full sequence; Flow has one open-ended focus phase. */
export function buildTimerPlan(preset: TimerPresetShape): TimerPlan {
  if (preset.focusSeconds === null || preset.plannedFocusBlocks === null) {
    return {
      phases: [
        { index: 0, kind: "focus", cycle: 1, plannedSeconds: null, isLongBreak: false },
      ],
      plannedFocusSeconds: null,
      plannedBreakSeconds: null,
    };
  }

  const phases: TimerPhase[] = [];
  let plannedBreakSeconds = 0;
  for (let cycle = 1; cycle <= preset.plannedFocusBlocks; cycle += 1) {
    phases.push({
      index: phases.length,
      kind: "focus",
      cycle,
      plannedSeconds: preset.focusSeconds,
      isLongBreak: false,
    });

    // A break after the final focus block is not useful—the session is done.
    if (cycle === preset.plannedFocusBlocks || preset.shortBreakSeconds === null) continue;

    const isLongBreak =
      preset.longBreakSeconds !== null &&
      preset.cyclesBeforeLongBreak !== null &&
      cycle % preset.cyclesBeforeLongBreak === 0;
    const seconds = isLongBreak ? preset.longBreakSeconds! : preset.shortBreakSeconds;
    phases.push({ index: phases.length, kind: "break", cycle, plannedSeconds: seconds, isLongBreak });
    plannedBreakSeconds += seconds;
  }

  return {
    phases,
    plannedFocusSeconds: preset.focusSeconds * preset.plannedFocusBlocks,
    plannedBreakSeconds,
  };
}

export type LiveTimer = {
  phaseIndex: number;
  state: "running" | "paused" | "finished";
  /** Phase start after its most recent resume. */
  startedAtMs: number;
  /** Null only for an open-ended Flow phase. */
  endsAtMs: number | null;
  /** Current phase duration, including any user-added time. */
  phaseDurationMs: number | null;
  /** Time already spent in the current open-ended phase before its last resume. */
  elapsedBeforeCurrentMs: number;
  /** Remaining duration preserved when paused. */
  pausedRemainingMs: number | null;
};

export type TimerSnapshot = {
  phase: TimerPhase;
  state: LiveTimer["state"];
  remainingMs: number | null;
  elapsedMs: number;
  completionPct: number | null;
  shouldAdvance: boolean;
};

export function startTimer(plan: TimerPlan, nowMs: number): LiveTimer {
  const phase = plan.phases[0];
  if (!phase) throw new Error("A timer plan needs a first phase");
  return {
    phaseIndex: 0,
    state: "running",
    startedAtMs: nowMs,
    endsAtMs: phase.plannedSeconds === null ? null : nowMs + phase.plannedSeconds * 1000,
    phaseDurationMs: phase.plannedSeconds === null ? null : phase.plannedSeconds * 1000,
    elapsedBeforeCurrentMs: 0,
    pausedRemainingMs: null,
  };
}

export function snapshotTimer(timer: LiveTimer, plan: TimerPlan, nowMs: number): TimerSnapshot {
  const phase = plan.phases[timer.phaseIndex];
  if (!phase) throw new Error("Timer phase does not exist in this plan");
  const plannedMs = timer.phaseDurationMs;
  const remainingMs =
    timer.endsAtMs === null
      ? null
      : timer.state === "paused"
        ? Math.max(0, timer.pausedRemainingMs ?? 0)
        : Math.max(0, timer.endsAtMs - nowMs);
  const elapsedMs =
    plannedMs === null || remainingMs === null
      ? timer.elapsedBeforeCurrentMs + (timer.state === "running" ? Math.max(0, nowMs - timer.startedAtMs) : 0)
      : Math.max(0, plannedMs - remainingMs);
  return {
    phase,
    state: timer.state,
    remainingMs,
    elapsedMs,
    completionPct: plannedMs === null || remainingMs === null ? null : Math.min(100, ((plannedMs - remainingMs) / plannedMs) * 100),
    shouldAdvance: timer.state === "running" && remainingMs === 0,
  };
}

export function pauseTimer(timer: LiveTimer, nowMs: number): LiveTimer {
  if (timer.state !== "running") return timer;
  return {
    ...timer,
    state: "paused",
    pausedRemainingMs: timer.endsAtMs === null ? null : Math.max(0, timer.endsAtMs - nowMs),
    elapsedBeforeCurrentMs:
      timer.endsAtMs === null
        ? timer.elapsedBeforeCurrentMs + Math.max(0, nowMs - timer.startedAtMs)
        : timer.elapsedBeforeCurrentMs,
  };
}

export function resumeTimer(timer: LiveTimer, nowMs: number): LiveTimer {
  if (timer.state !== "paused") return timer;
  return {
    ...timer,
    state: "running",
    startedAtMs: nowMs,
    endsAtMs: timer.pausedRemainingMs === null ? null : nowMs + timer.pausedRemainingMs,
    pausedRemainingMs: null,
  };
}

export function addTimerSeconds(timer: LiveTimer, seconds: number): LiveTimer {
  if (!Number.isInteger(seconds) || seconds <= 0) {
    throw new RangeError("Added time must be a positive whole number of seconds");
  }
  if (timer.endsAtMs === null) return timer;
  return timer.state === "paused"
    ? { ...timer, pausedRemainingMs: (timer.pausedRemainingMs ?? 0) + seconds * 1000, phaseDurationMs: timer.phaseDurationMs! + seconds * 1000 }
    : { ...timer, endsAtMs: timer.endsAtMs + seconds * 1000, phaseDurationMs: timer.phaseDurationMs! + seconds * 1000 };
}

/**
 * Move one phase only. Even after a long background gap we never silently
 * skip a break: the person chooses the next phase from the timer screen.
 */
export function advanceTimer(timer: LiveTimer, plan: TimerPlan, nowMs: number): LiveTimer {
  const next = plan.phases[timer.phaseIndex + 1];
  if (!next) return { ...timer, state: "finished", endsAtMs: null, pausedRemainingMs: null };
  return {
    phaseIndex: next.index,
    state: "running",
    startedAtMs: nowMs,
    endsAtMs: next.plannedSeconds === null ? null : nowMs + next.plannedSeconds * 1000,
    phaseDurationMs: next.plannedSeconds === null ? null : next.plannedSeconds * 1000,
    elapsedBeforeCurrentMs: 0,
    pausedRemainingMs: null,
  };
}
