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
        storageDays: 30,
      }).data,
    ).toMatchObject({ currency: "INR", theme: "dark", storageDays: 30 });
  });

  it("lets old clients omit storage days and rejects unsupported values", () => {
    const input = {
      name: null,
      timezone: "Asia/Kolkata",
      currency: "INR",
      theme: "system",
      weekStartsOn: 1,
    };
    expect(updateSettingsSchema.safeParse(input).success).toBe(true);
    expect(updateSettingsSchema.safeParse({ ...input, storageDays: 0 }).success).toBe(true);
    expect(updateSettingsSchema.safeParse({ ...input, storageDays: 15 }).success).toBe(false);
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
