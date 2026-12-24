import { describe, expect, it } from "vitest";

import { updateSettingsSchema } from "./settings-shared";

describe("settings validation", () => {
  it("accepts explicit app choices", () => {
    expect(
      updateSettingsSchema.safeParse({
        name: "Asha",
        timezone: "Asia/Kolkata",
        currency: "inr",
        theme: "dark",
        weekStartsOn: 1,
      }).data,
    ).toMatchObject({ currency: "INR", theme: "dark" });
  });

  it("rejects an invalid timezone or currency", () => {
    expect(
      updateSettingsSchema.safeParse({
        name: null,
        timezone: "Not/A_Zone",
        currency: "rupees",
        theme: "system",
        weekStartsOn: 1,
      }).success,
    ).toBe(false);
  });
});
