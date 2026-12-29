import Link from "next/link";
import { Timer } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import type { ActiveStudySession } from "@/lib/queries/study";

/** The study session you're in the middle of. */
export function FocusCard({ session }: { session: ActiveStudySession }) {
  const phase = session.plan.phases[session.currentPhaseIndex];
  return (
    <section aria-label="Focus">
      <CardHeader title="Focus" icon={Timer} accent="mind" action={<Link href="/study" className="tap text-[0.8125rem] text-accent hover:underline">Open</Link>} />
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0"><span className="block truncate text-[0.9375rem] font-medium">{session.intention}</span><span className="block text-[0.8125rem] text-text-muted">{session.status === "paused" ? "Paused" : phase?.kind === "break" ? "On a break" : `Focus block ${phase?.cycle ?? 1}`}</span></span>
        <Link href={`/study/${session.id}`} className={buttonVariants({ variant: "primary", size: "sm" })}>Resume</Link>
      </div>
    </section>
  );
}
