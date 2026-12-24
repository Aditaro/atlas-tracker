import { describe, expect, it } from "vitest";
import { movePart, partOrder, quickSettingsSchema } from "./quick-shared";

describe("the plus sheet's layout", () => {
  it("keeps your order, drops what it doesn't know and adds what is missing", () => {
    const order = partOrder(["money", "gone", "habits", "money"]);
    expect(order.slice(0, 3)).toEqual(["money", "habits", "challenges"]);
    expect(order).toHaveLength(8);
  });
  it("moves a part past the next one on screen, not past a hidden one", () => {
    const order = partOrder([]);
    expect(movePart(order, "habits", 1, ["habits", "money"]).indexOf("habits")).toBe(order.indexOf("money"));
    expect(movePart(order, "habits", -1, ["habits", "money"])).toEqual(order);
  });
  it("takes any part of the settings and nothing made up", () => {
    expect(quickSettingsSchema.safeParse({ links: ["fitness"] }).success).toBe(true);
    expect(quickSettingsSchema.safeParse({ links: ["https://example.com"] }).success).toBe(false);
    expect(quickSettingsSchema.safeParse({ order: ["nope"] }).success).toBe(false);
  });
});
