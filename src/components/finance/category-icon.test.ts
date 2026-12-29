import { Banknote, Coffee, Dumbbell, House, Repeat, ShoppingBasket, Smartphone, Utensils, Wallet } from "lucide-react";
import { describe, expect, it } from "vitest";
import { moneyIcon } from "./category-icon";

describe("moneyIcon", () => {
  it("fits the category, whatever its case or number", () => {
    expect([moneyIcon("Groceries"), moneyIcon("EATING OUT"), moneyIcon("rent"), moneyIcon("Subscriptions"), moneyIcon("Salary"), moneyIcon("Protein")]).toEqual([ShoppingBasket, Utensils, House, Repeat, Banknote, Dumbbell]);
  });
  it("takes the narrower word, and never part of one", () => {
    expect(moneyIcon("Phone bill")).toBe(Smartphone);
    expect(moneyIcon("Steam")).toBe(Wallet); // not tea
    expect(moneyIcon("Parents")).toBe(Wallet); // not rent
  });
  it("falls to the shop when the category says nothing, then to a wallet", () => {
    expect(moneyIcon("Other", "Chai")).toBe(Coffee);
    expect(moneyIcon(null, undefined, "")).toBe(Wallet);
  });
});
