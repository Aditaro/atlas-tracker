import { describe, expect, it } from "vitest";
import { planWishes, wishPatchSchema } from "./wishes";

const wish = (priceMinor: number, savedMinor = 0, wantBy: string | null = null) => ({ priceMinor, savedMinor, wantBy });

describe("planWishes", () => {
  it("fills the list from the top, so later things wait for earlier ones", () => {
    expect(planWishes([wish(3000), wish(2000, 500), wish(100, 100)], 1000, "2026-12-24")).toEqual([
      { leftMinor: 3000, buyBy: "2027-03-31", neededMinor: null },
      { leftMinor: 1500, buyBy: "2027-05-31", neededMinor: null },
      { leftMinor: 0, buyBy: "now", neededMinor: null },
    ]);
  });
  it("says what it would take when it would come too late, counting what is ahead", () => {
    const [, late] = planWishes([wish(1000), wish(3000, 0, "2027-02-10")], 1000, "2026-12-24");
    expect(late).toEqual({ leftMinor: 3000, buyBy: "2027-04-30", neededMinor: 4000 });
    expect(planWishes([wish(4000, 0, "2027-02-28")], 1000, "2026-12-24")[0].neededMinor).toBe(2000);
    expect(planWishes([wish(1000, 0, "2027-01-31")], 1000, "2026-12-24")[0].neededMinor).toBeNull();
    for (const tooSoon of ["2027-01-02", "2026-12-31", "2026-11-01"]) expect(planWishes([wish(900, 0, tooSoon)], 900, "2026-12-24")[0].neededMinor).toBe("now");
  });
  it("only suggests an amount that really gets it there in time", () => {
    for (const wantBy of ["2027-01-31", "2027-02-01", "2027-06-15", "2028-02-29"]) {
      const { neededMinor } = planWishes([wish(1000), wish(5555, 0, wantBy)], 1, "2026-12-24")[1];
      expect(planWishes([wish(1000), wish(5555, 0, wantBy)], neededMinor as number, "2026-12-24")[1].neededMinor).toBeNull();
    }
  });
  it("has no date without a monthly amount", () => {
    expect(planWishes([wish(1000), wish(1200, 0, "2027-06-01")], null, "2026-12-24")).toEqual([{ leftMinor: 1000, buyBy: null, neededMinor: null }, { leftMinor: 1200, buyBy: null, neededMinor: 440 }]);
  });
  it("needs something to change", () => {
    for (const nothing of [{}, { wasMinor: 5 }]) expect(wishPatchSchema.safeParse(nothing).success).toBe(false);
    expect(wishPatchSchema.safeParse({ savedMinor: 0 }).success).toBe(true);
  });
});
