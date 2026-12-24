/** A transfer must be exactly one debit leg and one credit leg. */
export function transferLegsByDirection<T extends { amountMinor: number }>(
  legs: readonly T[],
): { from: T; to: T } | null {
  if (legs.length !== 2) return null;

  const from = legs.find((leg) => leg.amountMinor < 0);
  const to = legs.find((leg) => leg.amountMinor > 0);
  return from && to && from.amountMinor + to.amountMinor === 0
    ? { from, to }
    : null;
}
