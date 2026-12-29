"use client";

import { useState } from "react";
import { BodyFigures, muscleFill } from "@/components/fitness/body-figures";
import { Card, CardHeader } from "@/components/ui/card";
import {
  levelsOf,
  MUSCLE_NAME,
  MUSCLES,
  setsText,
  untrainedMuscles,
  type MuscleSlug,
  type MuscleWeights,
} from "@/lib/fitness/muscles";
import { FATIGUE_LEVEL_RULES } from "@/lib/fitness/recovery";
import type { MuscleReadings } from "@/lib/queries/fitness";

/**
 * The body, read three ways.
 *
 * One figure, three questions — because they are genuinely different
 * questions and the same shading would answer them wrongly:
 *
 *   Balance   where the work went. RELATIVE to your hardest-worked muscle,
 *             since the question is proportion, not amount.
 *   Fatigue   what is still recovering. ABSOLUTE bands, so "recovered" keeps
 *             its meaning instead of drifting to "least tired thing on screen".
 *   Strength  what is slipping. Also absolute — how much has decayed since you
 *             last trained it.
 *
 * Shading is one hue at varying strength, never a rainbow: this is a magnitude
 * scale, and the reader has to be able to rank two regions at a glance.
 * Identity never rests on colour alone — every reading is also a named list
 * underneath, which is the part you actually act on.
 */

type Reading = "balance" | "fatigue" | "strength";

const READING: Record<
  Reading,
  { label: string; question: string; scale: [string, string] }
> = {
  balance: {
    label: "Balance",
    question: "Where the work went in the last 30 days",
    scale: ["least", "most"],
  },
  fatigue: {
    label: "Fatigue",
    question: "What is still recovering",
    scale: ["recovered", "tired"],
  },
  strength: {
    label: "Strength",
    question: "What is slipping",
    scale: ["holding", "slipped"],
  },
};

/** Shading per muscle, 0–4, for the chosen reading. */
function levelsFor(reading: Reading, readings: MuscleReadings) {
  if (reading === "balance") {
    // Relative: the question is proportion, so the hardest-worked muscle is
    // the top of the scale whatever the absolute number.
    return levelsOf(readings.balance);
  }
  if (reading === "fatigue") {
    return levelsOf(readings.fatigue, FATIGUE_LEVEL_RULES);
  }
  // Retained strength runs 1 (full) down to 0.5 (floor), and the thing worth
  // seeing is the DECAY — so it is inverted before shading, and a muscle you
  // have never trained stays blank rather than reading as fully slipped.
  const decay: MuscleWeights = {};
  for (const slug of MUSCLES) {
    const retained = readings.strength[slug];
    if (retained == null) continue;
    decay[slug] = 1 - retained;
  }
  return levelsOf(decay, [
    { at: 0.05, level: 1 },
    { at: 0.15, level: 2 },
    { at: 0.3, level: 3 },
    { at: 0.45, level: 4 },
  ]);
}

export function MuscleMap({ readings }: { readings: MuscleReadings }) {
  const [reading, setReading] = useState<Reading>("balance");
  const [active, setActive] = useState<MuscleSlug | null>(null);

  const levels = levelsFor(reading, readings);
  const spec = READING[reading];

  const ranked = MUSCLES.filter((slug) => (levels[slug] ?? 0) > 0).sort(
    (a, b) => (levels[b] ?? 0) - (levels[a] ?? 0) || (readings.balance[b] ?? 0) - (readings.balance[a] ?? 0),
  );
  const shown = active ?? ranked[0] ?? null;
  const pick = (slug: MuscleSlug) => setActive((now) => (now === slug ? null : slug));

  const neglected = untrainedMuscles(readings.balance);

  return (
    <div className="panels space-y-4">
      <div role="group" aria-label="What to show" className="segs">
        {(Object.keys(READING) as Reading[]).map((key) => <button key={key} type="button" onClick={() => setReading(key)} aria-pressed={reading === key}>{READING[key].label}</button>)}
      </div>

      <div><Card className="cut-card">
      <h2 className="text-[0.9375rem] font-normal text-text-secondary">{spec.question}</h2>
      {shown ? <p role="status" className="flex flex-wrap items-baseline gap-x-2"><span className="font-display text-2xl font-bold">{MUSCLE_NAME[shown]}</span><span data-numeric className="text-[0.9375rem] text-text-secondary">{caption(reading, shown, readings)}</span></p> : null}

      <BodyFigures
        className="mx-auto mt-3 max-w-lg"
        levels={levels}
        label={`${spec.question}. ${ranked.map((slug) => `${MUSCLE_NAME[slug]} ${caption(reading, slug, readings)}`).join(", ") || "Nothing to show"}`}
        active={active}
        onPick={pick}
      />

      {/* A magnitude legend, since the shading is a scale rather than a set of
          categories. */}
      <div className="mt-2 flex items-center gap-2 text-xs text-text-muted">
        <span>{spec.scale[0]}</span>
        <span className="flex flex-1 gap-[2px]">
          {[1, 2, 3, 4].map((level) => (
            <span
              key={level}
              className="h-1.5 flex-1 rounded-[1px]"
              style={{ background: muscleFill(level) }}
            />
          ))}
        </span>
        <span>{spec.scale[1]}</span>
      </div>
      </Card></div>

      {/* The part you act on. Colour never carries meaning alone. */}
      <section>
        <CardHeader title="Muscle by muscle" />
        {ranked.length > 0 ? (
          <ul className="-my-1 grid gap-x-5 min-[23rem]:grid-cols-2">
            {ranked.map((slug) => (
              <li key={slug}>
                <button type="button" aria-pressed={active === slug} onClick={() => pick(slug)} className="press flex min-h-11 w-full items-center gap-2 text-left text-sm">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-[2px]" style={{ background: muscleFill(levels[slug]) }} />
                  <span className={`min-w-0 flex-1 truncate ${active === slug ? "font-semibold" : "text-text-secondary"}`}>{MUSCLE_NAME[slug]}</span>
                  <span data-numeric className="shrink-0 text-[0.8125rem] text-text-muted">{caption(reading, slug, readings)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-text-muted">
            Nothing to show here yet. Log a few workouts and the map fills in.
          </p>
        )}

        {reading === "balance" && neglected.length > 0 ? (
          <p className="mt-4 text-sm text-text-muted">
            Untouched in the last 30 days:{" "}
            {neglected.map((slug) => MUSCLE_NAME[slug].toLowerCase()).join(", ")}.
          </p>
        ) : null}
      </section>
    </div>
  );
}

/** The number beside a muscle, in the unit that reading actually measures. */
function caption(
  reading: Reading,
  slug: MuscleSlug,
  readings: MuscleReadings,
): string {
  if (reading === "balance") {
    return setsText(readings.balance[slug] ?? 0);
  }
  if (reading === "fatigue") {
    const days = readings.daysSince[slug];
    return days == null ? "not yet" : days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
  }
  const retained = readings.strength[slug];
  return retained == null ? "not yet" : `${Math.round(retained * 100)}%`;
}
