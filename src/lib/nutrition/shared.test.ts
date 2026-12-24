import { describe, expect, it } from "vitest";
import {
  describeFood,
  describeServing,
  foodInputSchema,
  logEntrySchema,
  targetsSchema,
} from "./shared";

const validFood = { name: "Chicken breast", kcal: 165 };
const foodId = "00000000-0000-4000-8000-000000000001";
const entryId = "00000000-0000-4000-8000-000000000002";
const validLog = { foodId, date: "2026-12-23", amount: 1 };

describe("foodInputSchema", () => {
  it("applies serving defaults and trims text", () => {
    const result = foodInputSchema.parse({
      ...validFood,
      name: "  Chicken breast  ",
      brand: "  Licious  ",
      servingUnit: "  g  ",
    });
    expect(result).toMatchObject({
      name: "Chicken breast",
      brand: "Licious",
      servingSize: 100,
      servingUnit: "g",
    });
  });

  it("accepts complete food data and inclusive nutrient boundaries", () => {
    expect(foodInputSchema.safeParse({
      name: "x".repeat(120),
      brand: "x".repeat(80),
      servingSize: 100_000,
      servingUnit: "x".repeat(16),
      kcal: 100_000,
      proteinG: 0,
      carbsG: 100_000,
      fatG: null,
      fibreG: undefined,
      sugarG: 0,
      notes: "x".repeat(500),
    }).success).toBe(true);

    for (const servingSize of [0.01, 100_000]) {
      expect(foodInputSchema.safeParse({ ...validFood, servingSize }).success).toBe(true);
    }
    expect(foodInputSchema.safeParse({ ...validFood, kcal: 0 }).success).toBe(true);
  });

  it("rejects blank text, bad nutrients, and out-of-range servings", () => {
    const invalid = [
      { name: " " },
      { name: "x".repeat(121) },
      { brand: "x".repeat(81) },
      { servingSize: 0 },
      { servingSize: 0.009 },
      { servingSize: 100_001 },
      { servingUnit: " " },
      { servingUnit: "x".repeat(17) },
      { kcal: -1 },
      { kcal: 100_001 },
      { kcal: Number.NaN },
      { proteinG: -0.01 },
      { carbsG: 100_001 },
      { notes: "x".repeat(501) },
    ];

    for (const override of invalid) {
      expect(foodInputSchema.safeParse({ ...validFood, ...override }).success).toBe(false);
    }
  });
});

describe("logEntrySchema", () => {
  it("accepts valid logs at amount boundaries and trims notes", () => {
    const result = logEntrySchema.parse({ ...validLog, id: entryId, note: "  Lunch  " });
    expect(result.note).toBe("Lunch");
    for (const amount of [0.01, 100_000]) {
      expect(logEntrySchema.safeParse({ ...validLog, amount }).success).toBe(true);
    }
    expect(logEntrySchema.safeParse({ ...validLog, date: "2028-02-29", note: null }).success).toBe(true);
  });

  it("rejects bad ids, dates, amounts, and notes", () => {
    const invalid = [
      { id: "bad" },
      { foodId: "bad" },
      { date: "2026-02-29" },
      { date: "" },
      { amount: 0 },
      { amount: -1 },
      { amount: 100_001 },
      { note: "x".repeat(201) },
    ];

    for (const override of invalid) {
      expect(logEntrySchema.safeParse({ ...validLog, ...override }).success).toBe(false);
    }
  });
});

describe("targetsSchema", () => {
  it("allows empty, null, zero, and maximum targets", () => {
    expect(targetsSchema.parse({})).toEqual({});
    expect(targetsSchema.safeParse({
      kcal: 0,
      proteinG: 100_000,
      carbsG: null,
      fatG: undefined,
      fibreG: 0,
      sugarG: null,
    }).success).toBe(true);
  });

  it("rejects negative and excessive targets", () => {
    expect(targetsSchema.safeParse({ kcal: -1 }).success).toBe(false);
    expect(targetsSchema.safeParse({ proteinG: 100_001 }).success).toBe(false);
  });
});

describe("food descriptions", () => {
  it("includes only a present brand", () => {
    expect(describeFood({ name: "Chicken breast", brand: "Licious" })).toBe(
      "Chicken breast · Licious",
    );
    expect(describeFood({ name: "Chicken breast", brand: null })).toBe("Chicken breast");
    expect(describeFood({ name: "Chicken breast", brand: "" })).toBe("Chicken breast");
  });

  it("describes single and measured servings", () => {
    expect(describeServing({ servingSize: 1, servingUnit: "piece" })).toBe("per piece");
    expect(describeServing({ servingSize: 100, servingUnit: "g" })).toBe("per 100 g");
    expect(describeServing({ servingSize: 0.5, servingUnit: "cup" })).toBe("per 0.5 cup");
  });
});
