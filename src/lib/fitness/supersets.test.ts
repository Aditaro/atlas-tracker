import { describe, expect, it } from "vitest";

import { isLinkedUp, renumberGroups, toggleSupersetLink } from "./supersets";

const rows = (...groups: (number | null)[]) =>
  groups.map((supersetGroup, i) => ({ key: String(i), supersetGroup }));

describe("toggleSupersetLink", () => {
  it("pairs two previously ungrouped rows", () => {
    /*
     * This is the case that shipped broken. Only the tapped row was given a
     * group, so the row above kept null, `isLinkedUp` compared a number to
     * null, and the button did nothing visible or persisted.
     */
    const next = toggleSupersetLink(rows(null, null, null), 1);
    expect(next[0].supersetGroup).not.toBeNull();
    expect(next[1].supersetGroup).toBe(next[0].supersetGroup);
    expect(isLinkedUp(next, 1)).toBe(true);
  });

  it("extends an existing run rather than starting a second one", () => {
    const three = toggleSupersetLink(toggleSupersetLink(rows(null, null, null), 1), 2);
    expect(new Set(three.map((r) => r.supersetGroup)).size).toBe(1);
    expect(isLinkedUp(three, 1)).toBe(true);
    expect(isLinkedUp(three, 2)).toBe(true);
  });

  it("unlinks only the row you tapped", () => {
    const three = toggleSupersetLink(toggleSupersetLink(rows(null, null, null), 1), 2);
    const broken = toggleSupersetLink(three, 2);
    expect(broken[2].supersetGroup).toBeNull();
    // The pair above it survives.
    expect(isLinkedUp(broken, 1)).toBe(true);
  });

  it("does nothing on the first row — there is nothing above it", () => {
    expect(toggleSupersetLink(rows(null, null), 0)).toEqual(rows(null, null));
  });

  it("does not mutate the rows it was given", () => {
    const before = rows(null, null);
    toggleSupersetLink(before, 1);
    expect(before.every((row) => row.supersetGroup === null)).toBe(true);
  });
});

describe("renumberGroups", () => {
  it("numbers runs from zero, in order", () => {
    // Two separate pairs: rows 0-1 and rows 3-4.
    expect(renumberGroups(rows(7, 7, null, 9, 9))).toEqual([0, 0, null, 1, 1]);
  });

  it("dissolves a group left with one member", () => {
    // Whatever stale id row 2 still carries, it is alone and must come back
    // null — that is what "unpair the only other member" has to mean.
    expect(renumberGroups(rows(null, null, 4))).toEqual([null, null, null]);
  });

  it("keeps a run of three together", () => {
    expect(renumberGroups(rows(2, 2, 2))).toEqual([0, 0, 0]);
  });

  it("leaves an ungrouped list alone", () => {
    expect(renumberGroups(rows(null, null, null))).toEqual([null, null, null]);
  });

  it("survives a reorder that splits a pair apart", () => {
    // Same group id, no longer adjacent — neither is in a run any more.
    expect(renumberGroups(rows(3, null, 3))).toEqual([null, null, null]);
  });
});
