"use client";

import Link from "next/link";
import { PIECE } from "@/components/levels/pieces";
import { useDuel } from "@/components/today/use-duel";
import type { TodayPayload } from "@/components/today/use-habits-card";
import { foeFor } from "@/lib/duel";
import type { DateString } from "@/lib/dates";

/** Today's opponent, and the way to what you've won. `others` is how far along today's tasks and challenge rules are; habits come live from their card. */
export function DuelCard({ initial, others, today, userId }: { initial: TodayPayload; others: number[]; today: DateString; userId: string }) {
  const { total, left, health, strikes } = useDuel({ initial, others, today, userId });
  if (!total) return null;
  const foe = foeFor(today), Piece = PIECE[foe], down = left === 0, width = `${down ? 0 : health * 100}%`;
  const title = down ? "Checkmate" : `The ${foe}`, state = down ? `The ${foe} falls` : `${left} strike${left === 1 ? "" : "s"} left`;
  return (
    <Link href="/levels" aria-label={`${title}, ${state}. Open Levels`} className="press flex items-center gap-4 rounded-card bg-surface p-4 hover:bg-surface-2">
      <span key={strikes} aria-hidden className={`relative grid size-14 shrink-0 place-items-center ${strikes && !down ? "recoil" : ""}`}>
        <Piece strokeWidth={1.25} className={`size-12 ${down ? `fallen text-text-muted ${strikes ? "topple" : ""}` : "text-text"}`} />
        {strikes ? <svg viewBox="0 0 56 56" className="absolute inset-0 overflow-visible"><path d="M58 -4 Q 30 24 -4 60 Q 26 30 58 -4 Z" className="slash fill-text" /></svg> : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-2">
          <span className="font-display font-semibold">{title}</span>
          <span data-numeric className="text-xs text-text-muted">{state}</span>
        </p>
        <div role="progressbar" aria-label={`The ${foe}'s health`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(health * 100)} className="relative mt-2 h-2 overflow-hidden rounded-xs bg-surface-3">
          {/* The pale bar trails behind, so you can see how much that one took. */}
          <span className="absolute inset-y-0 left-0 bg-text-muted/50 transition-[width] delay-300 duration-500 ease-out" style={{ width }} />
          <span className="absolute inset-y-0 left-0 bg-text transition-[width] duration-150 ease-out" style={{ width }} />
        </div>
      </div>
    </Link>
  );
}
