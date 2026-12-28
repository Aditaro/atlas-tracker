import { describe, expect, it } from "vitest";
import { withJustSaved } from "./just-saved";

const list = (rows: { id: string }[]) => rows.map((r) => r.id).join(" ");
const saved = (row: { id: string; date?: string }, arrived = false) => ({ row, src: `blob:${row.id}`, arrived });

describe("withJustSaved", () => {
  const photos = [{ id: "b", date: "2026-12-26" }, { id: "a", date: "2026-12-20" }];

  it("puts a new photo on its day until the server has it, then shows it once with the picture in memory", () => {
    const c = { id: "c", date: "2026-12-23" };
    const before = withJustSaved(photos, [saved(c)]);
    expect(list(before)).toBe("b c a");
    expect(before[1]).toMatchObject({ src: "blob:c", waiting: true });
    const after = withJustSaved([photos[0], c, photos[1]], [saved(c)]);
    expect(list(after)).toBe("b c a");
    expect(after[1]).toMatchObject({ src: "blob:c", waiting: false });
    expect(after[0].src).toBeUndefined();
  });
  it("replaces the photo that day already had", () => {
    expect(list(withJustSaved(photos, [saved({ id: "new", date: "2026-12-26" })]))).toBe("new a");
  });
  it("doesn't bring back one that arrived and was then deleted", () => {
    expect(list(withJustSaved(photos, [saved({ id: "gone", date: "2026-12-26" }, true)]))).toBe("b a");
  });
  it("adds to the end where photos have no day", () => {
    expect(list(withJustSaved([{ id: "z" }, { id: "a" }], [saved({ id: "m" })]))).toBe("z a m");
  });
});
