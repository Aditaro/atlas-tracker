import { cn } from "@/lib/cn";

/**
 * Progression readout.
 *
 * The level number is set in the display face at weight — this is a number you
 * feel, not one you scan. The bar underneath is quiet on purpose; the level is
 * the thing worth looking at.
 */
export function XpBar({
  level,
  xpIntoLevel,
  xpForLevel,
  className,
}: {
  level: number;
  xpIntoLevel: number;
  xpForLevel: number;
  className?: string;
}) {
  const pct = xpForLevel > 0 ? Math.min(1, xpIntoLevel / xpForLevel) : 0;
  const remaining = Math.max(0, xpForLevel - xpIntoLevel);

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <div className="flex items-baseline gap-1.5">
        <span className="text-xs font-medium text-text-muted">
          Level
        </span>
        <span className="font-display text-2xl leading-none font-extrabold text-accent">
          {level}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div
          className="h-2 overflow-hidden rounded-full bg-surface-3"
          role="progressbar"
          aria-valuenow={Math.round(pct * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progress to level ${level + 1}`}
        >
          <div
            className="grow-in h-full rounded-full bg-accent transition-[width] duration-500"
            style={{ width: `${pct * 100}%` }}
          />
        </div>
        <p className="mt-1 text-xs text-text-muted">
          <span data-numeric>{remaining}</span> XP to level {level + 1}
        </p>
      </div>
    </div>
  );
}
