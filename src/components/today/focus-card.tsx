import Link from "next/link";
import { Play, Timer } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { ActiveStudySession } from "@/lib/queries/study";

/** A single clear Focus action belongs on Today, not behind Explore. */
export function FocusCard({ session }: { session: ActiveStudySession | null }) {
  const phase = session ? session.plan.phases[session.currentPhaseIndex] : null;
  return <Card><CardHeader title="Focus" icon={Timer} accent="mind" action={<Link href="/study" className="tap text-xs text-accent hover:underline">Open</Link>} />
    {session ? <div className="flex items-center justify-between gap-3"><span className="min-w-0"><span className="block truncate text-sm font-medium">{session.intention}</span><span className="block text-xs text-text-muted">{session.status === "paused" ? "Paused" : phase?.kind === "break" ? "On a break" : `Focus block ${phase?.cycle ?? 1}`}</span></span><Link href={`/study/${session.id}`} className={buttonVariants({ variant: "primary", size: "sm" })}>Resume</Link></div> : <div className="flex items-center justify-between gap-3"><p className="text-sm text-text-secondary">Set one intention and protect a block of time for it.</p><Link href="/study/new" className={buttonVariants({ variant: "primary", size: "sm" })}><Play className="size-4" />Start</Link></div>}
  </Card>;
}
