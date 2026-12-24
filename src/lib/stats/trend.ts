/**
 * "vs your own average" comparisons for the Stats page.
 *
 * Generic over plain numbers so one function serves "spend vs 3-month
 * average" (three priors) and "net worth vs 6 months ago" (one prior) alike,
 * rather than writing a near-identical comparator for each.
 */

export type TrendComparison = {
  avgValue: number;
  deltaValue: number;
  /** Positive: `current` is above the average of `priors`. */
  changeRatio: number;
};

/**
 * Returns null when there is nothing to compare against — no priors, or an
 * average of zero — mirroring `compareSpend`'s "first month has no trend"
 * contract in `finance/summary.ts`. Inventing a ratio against zero ("up ∞%")
 * is worse than saying nothing.
 */
export function compareToAverage(
  current: number,
  priors: readonly number[],
): TrendComparison | null {
  if (priors.length === 0) return null;
  const avgValue = priors.reduce((sum, v) => sum + v, 0) / priors.length;
  if (avgValue === 0) return null;
  const deltaValue = current - avgValue;
  return { avgValue, deltaValue, changeRatio: deltaValue / Math.abs(avgValue) };
}
