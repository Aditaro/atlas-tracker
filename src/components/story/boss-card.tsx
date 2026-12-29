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
    <Link href="/story" aria-label={`${name}, ${state}. Open the story`} className="press block rounded-card">
      <span className="cut-card flex items-center gap-4 bg-[light-dark(var(--surface),var(--surface-2))] p-4">
        <span ref={box} aria-hidden className="grid size-20 shrink-0 place-items-center">{children}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-xl leading-tight font-semibold">{name}</span>
          <HealthBar of={name} health={left / fight.full} />
          <span data-numeric className="mt-2 block text-[0.8125rem] font-medium">{state}</span>
          <span className="mt-0.5 block text-[0.8125rem] text-text-secondary">{line}</span>
        </span>
      </span>
    </Link>
  );
}
