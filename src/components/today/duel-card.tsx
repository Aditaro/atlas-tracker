"use client";

import Link from "next/link";
import { PIECE } from "@/components/levels/pieces";
import { HealthBar } from "@/components/today/health-bar";
import { useDuel } from "@/components/today/use-duel";
import type { TodayPayload } from "@/components/today/use-habits-card";
import { foeFor } from "@/lib/duel";
import type { DateString } from "@/lib/dates";

/** Today's opponent, and the way to what you've won. `others` is how far along today's tasks and challenge rules are; habits come live from their card. */
export function DuelCard({ initial, others, today, userId }: { initial: TodayPayload; others: number[]; today: DateString; userId: string }) {
  const { total, left, health, strikes } = useDuel({ initial, others, today, userId });
  if (!total) return null;
  const foe = foeFor(today), Piece = PIECE[foe], down = left === 0;
  const title = down ? "Checkmate" : `The ${foe}`, state = down ? `The ${foe} falls` : `${left} strike${left === 1 ? "" : "s"} left`;
  return (
    <Link href="/levels" aria-label={`${title}, ${state}. Open Levels`} className="press block rounded-card">
      <span className="cut-card flex items-center gap-4 bg-[light-dark(var(--surface),var(--surface-2))] p-4">
        <span key={strikes} aria-hidden className={`relative grid size-14 shrink-0 place-items-center ${strikes && !down ? "recoil" : ""}`}>
          <Piece strokeWidth={1.25} className={`size-12 ${down ? `fallen text-text-muted ${strikes ? "topple" : ""}` : "text-text"}`} />
          {strikes ? <svg viewBox="0 0 56 56" className="absolute inset-0 overflow-visible"><path d="M58 -4 Q 30 24 -4 60 Q 26 30 58 -4 Z" className="slash fill-text" /></svg> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-xl leading-tight font-semibold">{title}</span>
          <HealthBar of={`The ${foe}`} health={health} cuts={total} />
          <span data-numeric className="mt-2 block text-[0.8125rem] text-text-secondary">{state}</span>
        </span>
      </span>
    </Link>
  );
}
