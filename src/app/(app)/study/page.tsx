import Link from "next/link";
import { Plus } from "lucide-react";
import { ActiveStudyTimer } from "@/components/study/active-study-timer";
import { DeleteStudySession, DeleteTimerMode } from "@/components/study/delete-buttons";
import { StartStudySession } from "@/components/study/start-session";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { getActiveStudySession, getRecentStudySessions, getStudyPresets } from "@/lib/queries/study";

export const metadata = { title: "Study" };

export default async function StudyPage() {
  const user = await requireUser();
  const [presets, active, recent] = await Promise.all([getStudyPresets(user.id), getActiveStudySession(user.id), getRecentStudySessions(user.id)]);
  return <div><div className="flex items-start justify-between gap-3"><ModuleHeader module="study" title="Study" /><Link href="/study/presets/new" className={buttonVariants({ variant: "surface", size: "sm" }) + " mt-3"}><Plus className="size-4" />Mode</Link></div>
    {active ? <ActiveStudyTimer session={active} /> : <StartStudySession presets={presets} />}
    <Card className="mt-6"><CardHeader title="Timer modes" action={<Link href="/study/presets/new" className="text-sm text-accent">New</Link>} />
      {presets.length ? <ul className="divide-y divide-border">{presets.map((preset) => <li key={preset.id} className="flex items-center justify-between gap-3 py-3"><span><span className="block text-sm font-medium">{preset.name}</span><span className="block text-xs text-text-muted">{preset.focusSeconds === null ? "Open-ended Flow" : `${Math.round(preset.focusSeconds / 60)} / ${preset.shortBreakSeconds ? Math.round(preset.shortBreakSeconds / 60) : "—"} min · ${preset.plannedFocusBlocks} cycle${preset.plannedFocusBlocks === 1 ? "" : "s"}`}</span></span><DeleteTimerMode id={preset.id} name={preset.name} /></li>)}</ul> : <EmptyState message="Create a timer mode for the way you actually study, or start with Quick focus." />}
    </Card>
    {recent.length ? <Card className="mt-4"><CardHeader title="Recent sessions" /> <ul className="divide-y divide-border">{recent.map((session) => <li key={session.id} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0"><span className="block truncate text-sm font-medium">{session.intention}</span><span className="block text-xs text-text-muted">{session.method ?? "Study"} · {session.status === "cancelled" ? "Ended early" : "Completed"}</span></span><span className="flex shrink-0 items-center gap-2"><span data-numeric className="text-sm text-text-secondary">{Math.round(session.focusSecondsElapsed / 60)}m</span><DeleteStudySession id={session.id} intention={session.intention} /></span></li>)}</ul></Card> : null}
  </div>;
}
