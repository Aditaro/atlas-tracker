"use client";

import Link from "next/link";
import type { Moves } from "@/components/story/moves";
import { useBoss } from "@/components/story/use-boss";
import { useFight } from "@/components/story/use-fight";
import { HealthBar } from "@/components/today/health-bar";
import type { TodayPayload } from "@/components/today/use-habits-card";
import type { DateString } from "@/lib/dates";
import type { Fight } from "@/lib/story/rules";
import { daysText, lineOf } from "@/lib/story/says";
import type { Boss } from "@/lib/story/types";

/** The boss on Home, in place of the day's opponent. It takes every habit you tick, and the whole card opens the story. */
export function BossCard({ initial, others, fight, name, says, moves, today, userId, children }: { initial: TodayPayload; others: number; fight: Fight; name: string; says: Boss["says"]; moves: Moves; today: DateString; userId: string; children: React.ReactNode }) {
  const { left, strikes } = useBoss({ initial, others, fight, today, userId });
  const { box } = useFight({ moves, strikes });
  const state = left ? daysText(fight.daysLeft) : "One blow left", line = left ? lineOf(says, fight, left) : "Tap to finish it.";
  return (
    <Link href="/story" aria-label={`${name}, ${state}. Open the story`} className="press flex items-center gap-4 rounded-card bg-surface p-4 hover:bg-surface-2">
      <span ref={box} aria-hidden className="grid size-20 shrink-0 place-items-center">{children}</span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-2">
          <span className="font-display font-semibold">{name}</span>
          <span data-numeric className="shrink-0 text-xs text-text-muted">{state}</span>
        </p>
        <HealthBar of={name} health={left / fight.full} />
        <p className="mt-2 text-xs text-text-secondary">{line}</p>
      </div>
    </Link>
  );
}
