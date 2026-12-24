import { describe, expect, it } from "vitest";
import { normalisePayee, payeeCategoryLookup } from "./import-categories";

describe("payeeCategoryLookup", () => {
  const lookup = payeeCategoryLookup([
    { payee: "blue bottle", kind: "expense", categoryId: "food" },
    { payee: "blue bottle", kind: "income", categoryId: "refunds" },
  ]);

  it("matches trimmed, case-insensitive payees using the row's sign", () => {
    expect(normalisePayee("  Blue Bottle ")).toBe("blue bottle");
    expect(lookup(" BLUE BOTTLE ", -1_250)).toBe("food");
    expect(lookup("Blue Bottle", 1_250)).toBe("refunds");
  });

  it("leaves blank, unknown and zero-amount rows uncategorised", () => {
    expect(lookup("  ", -1_250)).toBeNull();
    expect(lookup("Somewhere else", -1_250)).toBeNull();
    expect(lookup("Blue Bottle", 0)).toBeNull();
  });
});
