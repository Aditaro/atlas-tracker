import type { CategoryKind } from "./shared";

export type PayeeCategoryMatch = {
  payee: string;
  kind: CategoryKind;
  categoryId: string;
};

export const normalisePayee = (payee: string) => payee.trim().toLowerCase();

/** Build an O(1) lookup from the set-based payee history query. */
export function payeeCategoryLookup(matches: readonly PayeeCategoryMatch[]) {
  const categories = new Map(
    matches.map((match) => [
      `${normalisePayee(match.payee)}|${match.kind}`,
      match.categoryId,
    ]),
  );

  return (payee: string, amountMinor: number): string | null => {
    const key = normalisePayee(payee);
    if (!key || amountMinor === 0) return null;
    const kind = amountMinor < 0 ? "expense" : "income";
    return categories.get(`${key}|${kind}`) ?? null;
  };
}
