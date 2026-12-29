/** An opponent's health, 0 to 1. The pale bar trails behind, so you can see how much that one took. */
export function HealthBar({ of, health }: { of: string; health: number }) {
  const width = `${health * 100}%`;
  return (
    <div role="progressbar" aria-label={`${of}'s health`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(health * 100)} className="relative mt-2 h-2 overflow-hidden rounded-xs bg-surface-3">
      <span className="absolute inset-y-0 left-0 bg-text-muted/50 transition-[width] delay-300 duration-500 ease-out" style={{ width }} />
      <span className="absolute inset-y-0 left-0 bg-text transition-[width] duration-150 ease-out" style={{ width }} />
    </div>
  );
}
