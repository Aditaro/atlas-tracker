import { describe, expect, it } from "vitest";

import { recipeSchema } from "./recipes";

describe("recipeSchema", () => {
  it("rejects a javascript: link", () => {
    expect(recipeSchema.safeParse({ name: "Dal", link: "javascript:alert(1)" }).success).toBe(false);
  });

  it("accepts an https link and turns a blank one into null", () => {
    expect(recipeSchema.parse({ name: "Dal", link: "https://example.com/dal" }).link).toBe("https://example.com/dal");
    expect(recipeSchema.parse({ name: "Dal", link: "  " }).link).toBeNull();
  });

  it("trims, lower-cases and de-duplicates tags", () => {
    const parsed = recipeSchema.parse({ name: "Dal", tags: [" Dinner ", "dinner", "", "Quick"] });
    expect(parsed.tags).toEqual(["dinner", "quick"]);
  });

  it("rejects a blank name", () => {
    expect(recipeSchema.safeParse({ name: "   " }).success).toBe(false);
  });
});
