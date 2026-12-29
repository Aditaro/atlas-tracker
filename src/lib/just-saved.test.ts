import { describe, expect, it } from "vitest";
import { withJustSaved } from "./just-saved";

type Row = { id: string; date?: string; series?: string; candid?: boolean };
const list = (rows: { id: string }[]) => rows.map((r) => r.id).join(" ");
const saved = <T extends Row>(row: T, arrived = false) => ({ row, src: `blob:${row.id}`, arrived });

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
  it("replaces only in its own set, and never for a candid photo", () => {
    const day = "2026-12-26", sets: Row[] = [{ id: "face", date: day, series: "Face" }, { id: "room", date: day, series: "Room" }, { id: "c1", date: day, candid: true }];
    expect(list(withJustSaved(sets, [saved<Row>({ id: "new", date: day, series: "face" })]))).toBe("new room c1");
    expect(list(withJustSaved(sets, [saved<Row>({ id: "c2", date: day, candid: true }), saved<Row>({ id: "c3", date: day, candid: true })]))).toBe("c3 c2 face room c1");
  });
  it("doesn't bring back one that arrived and was then deleted", () => {
    expect(list(withJustSaved(photos, [saved({ id: "gone", date: "2026-12-26" }, true)]))).toBe("b a");
  });
  it("adds to the end where photos have no day", () => {
    expect(list(withJustSaved([{ id: "z" }, { id: "a" }], [saved({ id: "m" })]))).toBe("z a m");
  });
});
