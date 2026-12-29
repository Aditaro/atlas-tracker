import { BODY_VIEW_BOX, FACETS, type BodyView } from "@/lib/fitness/body-paths";
import { cn } from "@/lib/cn";
import { levelsOf, MUSCLE_NAME, setsText, workedMuscles, workedText, type MuscleSlug, type MuscleWeights } from "@/lib/fitness/muscles";

/** How strong the colour is at each step, in percent. Mixed with the card's own colour, so a weak one is a deep red and never grey. */
const STRENGTH = [0, 32, 54, 77, 100];
export const muscleFill = (level = 0) => (level ? `color-mix(in srgb, var(--f-body) ${STRENGTH[level]}%, var(--surface))` : "var(--surface-3)");
/** The same colour on a facet turned to the light, or away from it. */
const lit = (fill: string, light: number) => (light ? `color-mix(in oklab, ${fill}, ${light > 0 ? "white" : "black"} 9%)` : fill);

type Pick = { active?: MuscleSlug | null; onPick?: (slug: MuscleSlug) => void };

/** Front and back, side by side. `label` says in words what the colours show. */
export function BodyFigures({ levels, label, className, ...pick }: { levels: Record<string, number>; label: string; className?: string } & Pick) {
  return (
    <div role="img" aria-label={label} className={cn("flex gap-1", className)}>
      <Figure view="front" levels={levels} {...pick} />
      <Figure view="back" levels={levels} {...pick} />
    </div>
  );
}

/** The figure beside the muscles that got the most sets. `found` says the main thing first, large. */
export function MusclesWorked({ load, title, found, empty, max = 3 }: { load: MuscleWeights; title: string; found?: string; empty?: string; max?: number }) {
  const levels = levelsOf(load), worked = workedMuscles(load);
  return (
    <div className="flex items-center gap-3">
      <BodyFigures levels={levels} label={workedText(load)} className="w-[54%] shrink-0 max-[23rem]:w-[44%]" />
      <div className="min-w-0 flex-1">
        <h2 className={found ? "font-sans text-[0.8125rem] text-text-secondary" : "text-base font-semibold"}>{title}</h2>
        {found ? <p className="font-display text-2xl leading-8 font-bold text-balance">{found}</p> : null}
        {worked.length ? (
          // The figure's label already says all of this out loud.
          <ul aria-hidden className="mt-2 space-y-1 text-sm">
            {worked.slice(0, max).map((slug) => (
              <li key={slug} className="flex items-center gap-2 max-[23rem]:gap-1.5">
                <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: muscleFill(levels[slug]) }} />
                <span className="min-w-0 flex-1 truncate">{MUSCLE_NAME[slug]}</span>
                <span data-numeric className="shrink-0 text-[0.8125rem] text-text-muted">{setsText(load[slug]!)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-pretty text-text-secondary">{empty}</p>}
      </div>
    </div>
  );
}

function Figure({ view, levels, active, onPick }: { view: BodyView; levels: Record<string, number> } & Pick) {
  return (
    <svg viewBox={BODY_VIEW_BOX} className="h-auto w-full min-w-0 flex-1" aria-hidden stroke="var(--surface)" strokeWidth={1.6} strokeLinejoin="miter">
      {[1, -1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          {FACETS[view].map(([slug, points, light]) => (
            <polygon
              key={points}
              points={points}
              fill={lit(muscleFill(slug ? levels[slug] : 0), light)}
              className={onPick && slug ? "cursor-pointer transition-opacity" : "transition-opacity"}
              opacity={active && active !== slug ? 0.35 : 1}
              onClick={onPick && slug ? () => onPick(slug) : undefined}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
