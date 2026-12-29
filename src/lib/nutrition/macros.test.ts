import { describe, expect, it } from "vitest";

import {
  dayAmounts,
  hitGoal,
  impliedKcal,
  kcalLooksWrong,
  macroWords,
  macroSplit,
  NUTRIENTS,
  progressFor,
  scaleFood,
  sumEntries,
  withTypedDay,
  type FoodNutrition,
} from "./macros";

/** Chicken breast, per 100 g. */
const chicken: FoodNutrition = {
  servingSize: 100,
  servingUnit: "g",
  kcal: 165,
  proteinG: 31,
  carbsG: 0,
  fatG: 3.6,
  fibreG: 0,
  sugarG: 0,
};

/** A food whose label only lists calories and protein. */
const shake: FoodNutrition = {
  servingSize: 30,
  servingUnit: "g",
  kcal: 120,
  proteinG: 24,
  carbsG: null,
  fatG: null,
  fibreG: null,
  sugarG: null,
};

describe("scaleFood", () => {
  it("scales to the amount eaten", () => {
    const scaled = scaleFood(chicken, 150);
    expect(scaled.kcal).toBe(247.5);
    expect(scaled.proteinG).toBe(46.5);
    expect(scaled.fatG).toBe(5.4);
  });

  it("handles a per-piece food", () => {
    const egg: FoodNutrition = { ...chicken, servingSize: 1, servingUnit: "piece", kcal: 78, proteinG: 6 };
    expect(scaleFood(egg, 3).kcal).toBe(234);
    expect(scaleFood(egg, 3).proteinG).toBe(18);
  });

  it("keeps unknown as unknown rather than inventing a zero", () => {
    const scaled = scaleFood(shake, 60);
    expect(scaled.proteinG).toBe(48);
    expect(scaled.carbsG).toBeNull();
    expect(scaled.fibreG).toBeNull();
  });

  it("does not divide by a zero serving size", () => {
    const broken: FoodNutrition = { ...chicken, servingSize: 0 };
    expect(scaleFood(broken, 100).kcal).toBe(0);
    expect(Number.isFinite(scaleFood(broken, 100).kcal)).toBe(true);
  });

  it("survives a non-finite amount", () => {
    expect(scaleFood(chicken, Number.NaN).kcal).toBe(0);
  });
});

describe("sumEntries", () => {
  it("adds up a day", () => {
    const day = sumEntries([
      { food: chicken, amount: 200 },
      { food: chicken, amount: 100 },
    ]);
    expect(day.totals.kcal).toBe(495);
    expect(day.totals.proteinG).toBe(93);
    expect(day.entries).toBe(2);
  });

  it("counts what it could not know, per field", () => {
    const day = sumEntries([
      { food: chicken, amount: 100 },
      { food: shake, amount: 30 },
    ]);
    // Both foods list protein, so protein is complete.
    expect(day.unknown.proteinG).toBe(0);
    expect(day.totals.proteinG).toBe(55);
    // Only one lists carbs — the total is a floor, and says so.
    expect(day.unknown.carbsG).toBe(1);
    expect(day.unknown.fibreG).toBe(1);
  });

  it("is all zeroes and no unknowns for an empty day", () => {
    const day = sumEntries([]);
    expect(NUTRIENTS.every((key) => day.totals[key] === 0)).toBe(true);
    expect(NUTRIENTS.every((key) => day.unknown[key] === 0)).toBe(true);
  });
});

describe("progressFor", () => {
  const day = sumEntries([{ food: chicken, amount: 200 }]);

  it("measures against a target", () => {
    const protein = progressFor(day, { proteinG: 150 }).find(
      (p) => p.key === "proteinG",
    )!;
    expect(protein.total).toBe(62);
    expect(protein.remaining).toBe(88);
    expect(protein.fraction).toBeCloseTo(62 / 150, 5);
  });

  it("clamps the bar without hiding the overshoot", () => {
    const over = progressFor(day, { kcal: 100 }).find((p) => p.key === "kcal")!;
    expect(over.fraction).toBe(1);
    // The number still says how far over you are.
    expect(over.remaining).toBe(-230);
  });

  it("still reports a field with no target set", () => {
    const sugar = progressFor(day, {}).find((p) => p.key === "sugarG")!;
    expect(sugar.target).toBeNull();
    expect(sugar.fraction).toBeNull();
    expect(sugar.total).toBe(0);
  });

  it("flags a total that is only a floor", () => {
    const partial = sumEntries([{ food: shake, amount: 30 }]);
    const carbs = progressFor(partial, { carbsG: 200 }).find(
      (p) => p.key === "carbsG",
    )!;
    expect(carbs.incomplete).toBe(true);
    const protein = progressFor(partial, {}).find((p) => p.key === "proteinG")!;
    expect(protein.incomplete).toBe(false);
  });
});

describe("macroSplit", () => {
  it("splits calories between the macros", () => {
    // 100 g protein (400), 100 g carbs (400), 0 fat.
    const split = macroSplit({
      kcal: 800,
      proteinG: 100,
      carbsG: 100,
      fatG: 0,
      fibreG: 0,
      sugarG: 0,
    })!;
    expect(split.proteinG).toBe(0.5);
    expect(split.carbsG).toBe(0.5);
    expect(split.fatG).toBe(0);
    expect(split.coverage).toBe(1);
  });

  it("says how much of the logged calories the macros account for", () => {
    // Macros imply 400 kcal but 800 were logged — half the day is undescribed.
    const split = macroSplit({
      kcal: 800,
      proteinG: 100,
      carbsG: 0,
      fatG: 0,
      fibreG: 0,
      sugarG: 0,
    })!;
    expect(split.coverage).toBe(0.5);
  });

  it("returns nothing rather than a fake split when no macros are known", () => {
    expect(
      macroSplit({ kcal: 500, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0, sugarG: 0 }),
    ).toBeNull();
  });
});

describe("kcal sanity check", () => {
  it("implies calories from the macros", () => {
    expect(impliedKcal(chicken)).toBe(156.4);
  });

  it("accepts a label that rounds a little", () => {
    // Real labels routinely disagree with their own macros by a few percent.
    expect(kcalLooksWrong(165, chicken)).toBe(false);
  });

  it("catches a typo", () => {
    expect(kcalLooksWrong(100, { ...chicken, fatG: 40 })).toBe(true);
  });

  it("stays quiet when it cannot judge", () => {
    // Protein alone implies nothing about the total.
    expect(kcalLooksWrong(120, shake)).toBe(false);
    expect(impliedKcal({ proteinG: null, carbsG: null, fatG: null, fibreG: null, sugarG: null }))
      .toBeNull();
  });
});

describe("hitGoal", () => {
  it("counts protein and fibre as minimums", () => {
    expect(hitGoal("proteinG", 150, 150)).toBe(true);
    expect(hitGoal("proteinG", 149.9, 150)).toBe(false);
    expect(hitGoal("fibreG", 40, 30)).toBe(true);
    expect(hitGoal("fibreG", 20, 30)).toBe(false);
  });

  it("counts sugar as a ceiling", () => {
    expect(hitGoal("sugarG", 25, 25)).toBe(true);
    expect(hitGoal("sugarG", 0, 25)).toBe(true);
    expect(hitGoal("sugarG", 25.1, 25)).toBe(false);
  });

  it("allows calories, carbs and fat within 10% either side", () => {
    expect(hitGoal("kcal", 2000, 2000)).toBe(true);
    // The edges are inclusive.
    expect(hitGoal("kcal", 2200, 2000)).toBe(true);
    expect(hitGoal("kcal", 1800, 2000)).toBe(true);
    expect(hitGoal("carbsG", 220.01, 200)).toBe(false);
    expect(hitGoal("carbsG", 179.99, 200)).toBe(false);
    expect(hitGoal("fatG", 90, 100)).toBe(true);
    expect(hitGoal("fatG", 110, 100)).toBe(true);
    expect(hitGoal("fatG", 110.5, 100)).toBe(false);
  });

  it("is unknown when either number is missing", () => {
    expect(hitGoal("proteinG", null, 150)).toBeNull();
    expect(hitGoal("proteinG", 150, null)).toBeNull();
    expect(hitGoal("kcal", undefined, 2000)).toBeNull();
  });
});

describe("dayAmounts and withTypedDay", () => {
  const logged = sumEntries([{ food: shake, amount: 30 }]);

  it("lets a typed figure replace the logged sum, and falls back when empty", () => {
    const amounts = dayAmounts(logged, { kcal: 1900, proteinG: null });
    expect(amounts.kcal).toBe(1900);
    expect(amounts.proteinG).toBe(24);
    // Nothing logged carbs and nothing typed: unknown, not zero.
    expect(amounts.carbsG).toBeNull();
  });

  it("does not count a typed day twice", () => {
    const day = withTypedDay(logged, { kcal: 1900 });
    expect(day.totals.kcal).toBe(1900);
    expect(day.unknown.kcal).toBe(0);
  });

  it("leaves a logged-only day exactly as it was", () => {
    expect(withTypedDay(logged, null)).toBe(logged);
  });
});

describe("macroWords", () => {
  const targets = { kcal: 2000, proteinG: 120, carbsG: 200, fatG: 60 };
  it("puts protein first, then calories, and says over as well as under", () => {
    expect(macroWords({ kcal: 900, proteinG: 75, carbsG: 90, fatG: 20 }, targets)).toBe("45 g of protein to go");
    expect(macroWords({ kcal: 900, proteinG: 130, carbsG: 90, fatG: 20 }, targets)).toBe("1,100 kcal to go");
    expect(macroWords({ kcal: 2300, proteinG: 130, carbsG: 200, fatG: 60 }, targets)).toBe("300 kcal over");
  });
  it("only claims every goal when every one is known", () => {
    expect(macroWords({ kcal: 1950, proteinG: 120, carbsG: 200, fatG: 60 }, targets)).toBe("Every goal met today");
    expect(macroWords({ kcal: 1950, proteinG: 120, carbsG: null, fatG: 60 }, targets)).toBe("On target so far");
  });
  it("says so when nothing is logged, and nothing without a goal", () => {
    expect(macroWords({}, targets)).toBe("Nothing logged yet today");
    expect(macroWords({ kcal: 900 }, {})).toBeNull();
  });
});
