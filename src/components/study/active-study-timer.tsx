"use client";

import { StudyTimer } from "@/components/study/study-timer";
import { useActiveStudyTimer } from "@/components/study/use-active-study-timer";
import { Quote } from "@/components/ui/quote";
import type { ActiveStudySession } from "@/lib/queries/study";

/** The running session: the timer, and whether its last change reached the server. */
export function ActiveStudyTimer({ session }: { session: ActiveStudySession }) {
  const { live, saving, error, resetKey, onLiveStateChange, onFinish } = useActiveStudyTimer(session);

  return <div className="mt-4 space-y-2"><Quote mood="going" seed={session.id} className="text-center" /><StudyTimer key={`${session.id}:${resetKey}`} plan={session.plan} initialLiveState={live} intention={session.intention} note={session.notes} controlsDisabled={saving} onLiveStateChange={onLiveStateChange} onFinish={onFinish} />{saving ? <p className="text-center text-xs text-text-muted">Saving timer state…</p> : null}{error ? <p className="text-center text-xs text-critical" role="alert">{error}</p> : null}</div>;
}
