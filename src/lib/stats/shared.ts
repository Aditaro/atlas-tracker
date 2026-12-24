/**
 * One safe-division primitive, reused by every rate card on the Stats page
 * instead of five ad-hoc `x/y || 0`s that each get a chance to divide by zero
 * differently.
 */
export function ratio(numerator: number, denominator: number): number {
  return denominator <= 0 ? 0 : numerator / denominator;
}
