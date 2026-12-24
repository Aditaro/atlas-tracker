"use client";

import { Pause, Play, Plus, SkipForward, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TimerAlertControls } from "@/components/study/timer-alert-controls";
import { useStudyTimer, type StudyTimerChangeReason, type StudyTimerFinishReason } from "@/components/study/use-study-timer";
import { cn } from "@/lib/cn";
import type { LiveTimer, TimerPlan, TimerSnapshot } from "@/lib/study-timer";

export type StudyTimerProps = {
  /** The immutable sequence for this session. It is deliberately not rebuilt by the timer. */
  plan: TimerPlan;
  /** Saved live state supplied by the owning page/session record. */
  initialLiveState: LiveTimer;
  /** Optional, small piece of context. Detailed session metadata belongs to the owning page. */
  intention?: string | null;
  note?: string | null;
  /** Persists a person-initiated change. Ticks never call this callback. */
  onLiveStateChange?: (next: LiveTimer, reason: StudyTimerChangeReason) => void;
  /** Lets the session owner store an honest early stop or normal completion. */
  onFinish?: (snapshot: TimerSnapshot, reason: StudyTimerFinishReason) => void;
  /** Keeps local state aligned while a durable transition is being saved. */
  controlsDisabled?: boolean;
  className?: string;
};

/** Human-readable, tabular-friendly time for the active display. */
export function formatStudyDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1_000));
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  const two = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`;
}

function phaseDescription(snapshot: TimerSnapshot): string {
  if (snapshot.phase.kind === "focus") return `Focus block ${snapshot.phase.cycle}`;
  return snapshot.phase.isLongBreak ? "Long break" : "Short break";
}

/** The timer is intentionally a small client island; `useStudyTimer` keeps its clock. */
export function StudyTimer({
  plan,
  initialLiveState,
  intention,
  note,
  onLiveStateChange,
  onFinish,
  controlsDisabled = false,
  className,
}: StudyTimerProps) {
  const { state, nextPhase, snapshot, alerts, pauseOrResume, advance, endEarly, addFiveMinutes } = useStudyTimer({ plan, initialLiveState, onLiveStateChange, onFinish });
  const isFlow = snapshot.remainingMs === null;
  const displayMilliseconds = isFlow ? snapshot.elapsedMs : (snapshot.remainingMs ?? 0);
  const displayLabel = isFlow ? "Elapsed" : "Remaining";
  const phaseIsComplete = snapshot.shouldAdvance;
  const isFinished = state === "finished";
  const progress = snapshot.completionPct ?? 0;
  const canAddTime = !isFlow && !isFinished;

  return (
    <section
      aria-label="Study timer"
      className={cn(
        "relative isolate overflow-hidden rounded-card border border-border bg-[#0d0f16] px-5 py-6 text-[#f5f7fb] shadow-[var(--shadow)] sm:px-8 sm:py-8",
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-0 opacity-30" aria-hidden="true" style={{ background: `radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--accent) ${Math.max(8, progress * 0.35)}%, transparent), transparent 58%)` }} />
      <div className="relative mx-auto flex max-w-md flex-col items-center text-center">
        <p className="text-sm font-medium tracking-wide text-[#c5cbda]">{isFinished ? "Session complete" : phaseDescription(snapshot)}</p>
        {intention ? <p className="mt-1 line-clamp-2 text-sm text-[#aeb6c7]">{intention}</p> : null}
        {note ? <p className="mt-1 line-clamp-2 text-xs text-[#8e98aa]">{note}</p> : null}

        <div
          className="mt-7 grid size-64 place-items-center rounded-full p-3 sm:size-72"
          style={{ background: `conic-gradient(var(--accent) ${progress}%, rgba(255,255,255,0.11) 0)` }}
        >
          <div className="grid size-full place-items-center rounded-full bg-[#0d0f16] px-3">
            <div>
              <p className="text-xs font-medium tracking-[0.18em] text-[#aeb6c7] uppercase">{displayLabel}</p>
              <time
                className="tnum mt-1 block text-5xl font-semibold tracking-[-0.07em] sm:text-6xl"
                dateTime={`PT${Math.ceil(displayMilliseconds / 1_000)}S`}
                role="timer"
                aria-label={`${displayLabel}: ${formatStudyDuration(displayMilliseconds)}`}
              >
                {formatStudyDuration(displayMilliseconds)}
              </time>
              {isFlow ? <p className="mt-2 text-xs text-[#aeb6c7]">Flow session</p> : null}
            </div>
          </div>
        </div>

        <p className="sr-only" aria-live="polite">
          {isFinished
            ? "Study session complete."
            : phaseIsComplete
              ? `${phaseDescription(snapshot)} is complete. Choose the next phase when ready.`
              : `${phaseDescription(snapshot)} ${state}.`}
        </p>

        {phaseIsComplete ? (
          <div className="mt-7 w-full rounded-xl border border-white/15 bg-white/5 p-4 text-left">
            <p className="font-medium">{nextPhase ? `${phaseDescription(snapshot)} is complete.` : "Final focus block is complete."}</p>
            <p className="mt-1 text-sm text-[#aeb6c7]">{nextPhase ? `Start ${nextPhase.kind === "focus" ? `focus block ${nextPhase.cycle}` : nextPhase.isLongBreak ? "a long break" : "a short break"} when you are ready.` : "Finish to record this session."}</p>
          </div>
        ) : null}

        {!isFinished ? <TimerAlertControls alerts={alerts} /> : null}

        {!isFinished ? (
          <div className="mt-7 grid w-full grid-cols-2 gap-3">
            {phaseIsComplete ? (
              <Button variant="primary" size="lg" onClick={advance} disabled={controlsDisabled} className="col-span-2 w-full">
                <SkipForward className="size-4" />
                {nextPhase ? "Start next phase" : "Finish session"}
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={pauseOrResume} disabled={controlsDisabled} className="w-full">
                {state === "running" ? <Pause className="size-4" /> : <Play className="size-4" />}
                {state === "running" ? "Pause" : "Resume"}
              </Button>
            )}
            <Button variant="surface" size="lg" onClick={endEarly} disabled={controlsDisabled} className="border-white/20 bg-white/10 text-white hover:bg-white/15">
              <Square className="size-4" />
              End session
            </Button>
            {canAddTime && !phaseIsComplete ? (
              <Button variant="ghost" size="md" onClick={addFiveMinutes} disabled={controlsDisabled} className="col-span-2 text-[#d9deeb] hover:bg-white/10 hover:text-white">
                <Plus className="size-4" />
                Add 5 minutes
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
