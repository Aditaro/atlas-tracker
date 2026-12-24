"use client";

import { useState } from "react";
import { BODY_PATHS, BODY_VIEW_BOX, SILHOUETTE_PATHS, type BodyView } from "@/lib/fitness/body-paths";
import { cn } from "@/lib/cn";
import {
  levelsOf,
  MUSCLE_NAME,
  MUSCLES,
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
    question: "Where the work went",
    scale: ["least", "most"],
  },
  fatigue: {
    label: "Fatigue",
    question: "What is still recovering",
    scale: ["recovered", "cooked"],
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

const FILL_OPACITY = [0, 0.22, 0.44, 0.68, 1];

export function MuscleMap({ readings }: { readings: MuscleReadings }) {
  const [reading, setReading] = useState<Reading>("balance");
  const [active, setActive] = useState<MuscleSlug | null>(null);

  const levels = levelsFor(reading, readings);
  const spec = READING[reading];

  const neglected = untrainedMuscles(readings.balance);
  const ranked = MUSCLES.filter((slug) => (levels[slug] ?? 0) > 0).sort(
    (a, b) => (levels[b] ?? 0) - (levels[a] ?? 0),
  );

  return (
    <div>
      <div className="flex gap-1 rounded-lg bg-surface-2 p-1">
        {(Object.keys(READING) as Reading[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setReading(key)}
            aria-pressed={reading === key}
            className={cn(
              "flex-1 rounded px-2 py-2 text-xs transition-colors",
              reading === key
                ? "bg-surface text-text"
                : "text-text-muted hover:text-text-secondary",
            )}
          >
            {READING[key].label}
          </button>
        ))}
      </div>

      <p className="mt-2 text-sm text-text-secondary">{spec.question}</p>

      <div className="mt-3 flex gap-2">
        {(["front", "back"] as BodyView[]).map((view) => (
          <BodyFigure
            key={view}
            view={view}
            levels={levels}
            active={active}
            onHover={setActive}
          />
        ))}
      </div>

      {/* A magnitude legend, since the shading is a scale rather than a set of
          categories. */}
      <div className="mt-2 flex items-center gap-2 text-xs text-text-muted">
        <span>{spec.scale[0]}</span>
        <span className="flex flex-1 gap-[2px]">
          {FILL_OPACITY.slice(1).map((opacity) => (
            <span
              key={opacity}
              className="h-1.5 flex-1 rounded-[1px]"
              style={{ background: "var(--f-body)", opacity }}
            />
          ))}
        </span>
        <span>{spec.scale[1]}</span>
      </div>

      {/* The part you act on. Colour never carries meaning alone. */}
      {ranked.length > 0 ? (
        <ul className="mt-4 space-y-1">
          {ranked.slice(0, 6).map((slug) => (
            <li
              key={slug}
              onMouseEnter={() => setActive(slug)}
              onMouseLeave={() => setActive(null)}
              className="flex items-center gap-2 text-sm"
            >
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-[2px]"
                style={{
                  background: "var(--f-body)",
                  opacity: FILL_OPACITY[levels[slug] ?? 0],
                }}
              />
              <span className="min-w-0 flex-1 truncate text-text-secondary">
                {MUSCLE_NAME[slug]}
              </span>
              <span data-numeric className="shrink-0 text-xs text-text-muted">
                {caption(reading, slug, readings)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-text-muted">
          Nothing to read yet — log a few sessions and the map fills in.
        </p>
      )}

      {reading === "balance" && neglected.length > 0 ? (
        <p className="mt-3 text-xs text-text-muted">
          Untouched in the last {readings.windowDays >= 30 ? "30 days" : "window"}:{" "}
          {neglected.map((slug) => MUSCLE_NAME[slug].toLowerCase()).join(", ")}.
        </p>
      ) : null}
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
    const sets = readings.balance[slug] ?? 0;
    return `${Math.round(sets * 10) / 10} sets`;
  }
  if (reading === "fatigue") {
    const days = readings.daysSince[slug];
    return days == null ? "—" : days === 0 ? "today" : `${days}d ago`;
  }
  const retained = readings.strength[slug];
  return retained == null ? "—" : `${Math.round(retained * 100)}%`;
}

function BodyFigure({
  view,
  levels,
  active,
  onHover,
}: {
  view: BodyView;
  levels: Record<string, number>;
  active: MuscleSlug | null;
  onHover: (slug: MuscleSlug | null) => void;
}) {
  return (
    <figure className="m-0 min-w-0 flex-1">
      <svg
        // Each view is a window onto one shared canvas — the back figure sits
        // to the right of the front one, so its origin is not zero.
        viewBox={`${BODY_VIEW_BOX[view].x} ${BODY_VIEW_BOX[view].y} ${BODY_VIEW_BOX[view].width} ${BODY_VIEW_BOX[view].height}`}
        className="h-auto w-full"
        role="img"
        aria-label={`${view === "front" ? "Front" : "Back"} view`}
      >
        {/* The silhouette first, so shaded muscles sit on top of it. */}
        {SILHOUETTE_PATHS[view].map((d, index) => (
          <path key={`s-${index}`} d={d} fill="var(--surface-3)" />
        ))}

        {Object.entries(BODY_PATHS[view]).map(([slug, paths]) =>
          paths.map((d, index) => {
            const level = levels[slug] ?? 0;
            return (
              <path
                key={`${slug}-${index}`}
                d={d}
                onMouseEnter={() => onHover(slug as MuscleSlug)}
                onMouseLeave={() => onHover(null)}
                fill={level > 0 ? "var(--f-body)" : "var(--surface-3)"}
                fillOpacity={level > 0 ? FILL_OPACITY[level] : 1}
                stroke={active === slug ? "var(--accent)" : "var(--bg)"}
                strokeWidth={active === slug ? 6 : 2}
              >
                <title>{MUSCLE_NAME[slug as MuscleSlug]}</title>
              </path>
            );
          }),
        )}
      </svg>
      <figcaption className="mt-1 text-center text-[11px] text-text-muted">
        {view === "front" ? "Front" : "Back"}
      </figcaption>
    </figure>
  );
}
