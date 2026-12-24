/**
 * supersets.ts — grouping exercises that are worked back-to-back.
 *
 * Pure list surgery, kept out of the routine editor so it can be tested as
 * itself rather than through a component. It shipped broken once precisely
 * because it lived inline: only the tapped row was given a group, the row
 * above kept `null`, and the "is this pair linked" comparison was therefore
 * `n === null` — so the button did nothing at all for any pair that had not
 * already come out of the database.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */

/** Anything with a superset group. The editor's rows satisfy this. */
export type Groupable = { supersetGroup?: number | null };

/** Is this row worked together with the one above it? */
export function isLinkedUp(rows: readonly Groupable[], index: number): boolean {
  const row = rows[index];
  const above = rows[index - 1];
  return (
    row?.supersetGroup != null && row.supersetGroup === above?.supersetGroup
  );
}

/**
 * Link a row to the one above it, or break the pair.
 *
 * Linking moves BOTH rows: the one above adopts the group when it has none.
 * Unlinking clears only the row you tapped, so breaking the last member of a
 * three leaves the other two together.
 */
export function toggleSupersetLink<T extends Groupable>(
  rows: readonly T[],
  index: number,
): T[] {
  const above = rows[index - 1];
  if (!above) return [...rows];

  if (isLinkedUp(rows, index)) {
    return rows.map((row, i) =>
      i === index ? { ...row, supersetGroup: null } : { ...row },
    );
  }

  const group = above.supersetGroup ?? index - 1;
  return rows.map((row, i) =>
    i === index || (i === index - 1 && row.supersetGroup == null)
      ? { ...row, supersetGroup: group }
      : { ...row },
  );
}

/**
 * Renumber groups from the final order.
 *
 * Called on save so a group id is never stale, and a group left with one
 * member after a reorder or a removal dissolves itself — which is what
 * "unpair the only other member" should mean, without anywhere having to
 * special-case it.
 */
export function renumberGroups<T extends Groupable>(
  rows: readonly T[],
): (number | null)[] {
  const groupOf = new Map<number, number>();
  let next = 0;

  return rows.map((row, index) => {
    if (!isLinkedUp(rows, index)) {
      // A run starts here only if the row BELOW joins it.
      return isLinkedUp(rows, index + 1)
        ? (groupOf.set(index, groupOf.get(index) ?? next++), groupOf.get(index)!)
        : null;
    }
    const start = index - 1;
    const id = groupOf.get(start) ?? next++;
    groupOf.set(start, id);
    groupOf.set(index, id);
    return id;
  });
}
