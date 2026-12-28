import { useId } from "react";
import { BODY_VIEW_BOX, DETAIL, HAIR, HEAD, MUSCLE_SHAPES, OUTLINE, type BodyView } from "@/lib/fitness/body-paths";
import { cn } from "@/lib/cn";
import { levelsOf, MUSCLE_NAME, setsText, workedMuscles, workedText, type MuscleSlug, type MuscleWeights } from "@/lib/fitness/muscles";

/** How strong the colour is at each step, in percent. Mixed rather than see-through, so nothing shows from underneath. */
const STRENGTH = [0, 22, 44, 68, 100];
export const muscleFill = (level = 0) => `color-mix(in srgb, var(--f-body) ${STRENGTH[level]}%, var(--surface-3))`;

type Hover = { active?: MuscleSlug | null; onHover?: (slug: MuscleSlug | null) => void };

/** Front and back, side by side. `label` says in words what the colours show. */
export function BodyFigures({ levels, label, detail = false, className, ...hover }: { levels: Record<string, number>; label: string; detail?: boolean; className?: string } & Hover) {
  return (
    <div role="img" aria-label={label} className={cn("flex gap-2", className)}>
      <Figure view="front" levels={levels} detail={detail} {...hover} />
      <Figure view="back" levels={levels} detail={detail} {...hover} />
    </div>
  );
}

/** The figure small, beside the muscles that got the most sets. */
export function MusclesWorked({ load, title, empty, max = 3 }: { load: MuscleWeights; title: string; empty?: string; max?: number }) {
  const levels = levelsOf(load), worked = workedMuscles(load);
  return (
    <div className="flex items-center gap-4">
      <BodyFigures levels={levels} label={workedText(load)} className="w-32 shrink-0" />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold text-text-secondary">{title}</h2>
        {worked.length ? (
          // The figure's label already says all of this out loud.
          <ul aria-hidden className="mt-1.5 space-y-1 text-sm">
            {worked.slice(0, max).map((slug) => (
              <li key={slug} className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: muscleFill(levels[slug]) }} />
                <span className="min-w-0 flex-1 truncate">{MUSCLE_NAME[slug]}</span>
                <span data-numeric className="shrink-0 text-xs text-text-muted">{setsText(load[slug]!)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1.5 text-sm text-pretty text-text-muted">{empty}</p>}
      </div>
    </div>
  );
}

function Figure({ view, levels, detail, active, onHover }: { view: BodyView; levels: Record<string, number>; detail: boolean } & Hover) {
  const clip = useId();
  const both = (d: string, props: React.SVGProps<SVGPathElement>, key?: string) => (
    <g key={key}>
      <path d={d} vectorEffect="non-scaling-stroke" {...props} />
      <path d={d} vectorEffect="non-scaling-stroke" transform="scale(-1 1)" {...props} />
    </g>
  );
  return (
    <svg viewBox={BODY_VIEW_BOX} className="h-auto w-full min-w-0 flex-1" aria-hidden fill="none" stroke="var(--text-muted)" strokeWidth={detail ? 1.5 : 0.9} strokeLinejoin="round" strokeLinecap="round">
      <clipPath id={clip}>
        <path d={OUTLINE} />
        <path d={OUTLINE} transform="scale(-1 1)" />
      </clipPath>
      {both(OUTLINE, { fill: "var(--surface-2)", stroke: "none" })}
      <g clipPath={`url(#${clip})`}>
        {MUSCLE_SHAPES[view].map(([slug, d]) => both(d, {
          fill: muscleFill(levels[slug]),
          ...(active === slug ? { stroke: "var(--accent)", strokeWidth: 4 } : null),
          onMouseEnter: onHover && (() => onHover(slug)),
          onMouseLeave: onHover && (() => onHover(null)),
        }, slug))}
        {detail ? DETAIL[view].map((d) => both(d, { strokeOpacity: 0.45, pointerEvents: "none" }, d)) : null}
      </g>
      {both(OUTLINE, {})}
      {both(HEAD, { fill: "var(--surface-2)", stroke: "none" })}
      {both(HAIR[view], { fill: "var(--surface-3)", stroke: "none" })}
      {both(HEAD, {})}
    </svg>
  );
}
