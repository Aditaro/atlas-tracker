import { describe, expect, it } from "vitest";
import { transferLegsByDirection } from "./transfer";

describe("transferLegsByDirection", () => {
  it("identifies the debit and credit legs regardless of their stored order", () => {
    const result = transferLegsByDirection([
      { id: "credit", amountMinor: 2_500 },
      { id: "debit", amountMinor: -2_500 },
    ]);

    expect(result).toEqual({
      from: { id: "debit", amountMinor: -2_500 },
      to: { id: "credit", amountMinor: 2_500 },
    });
  });

  const malformedGroups = [
    [],
    [{ amountMinor: -1 }],
    [{ amountMinor: -1 }, { amountMinor: -1 }],
    [{ amountMinor: 1 }, { amountMinor: 1 }],
    [{ amountMinor: -100 }, { amountMinor: 50 }],
    [{ amountMinor: -1 }, { amountMinor: 1 }, { amountMinor: 1 }],
    [{ amountMinor: -1 }, { amountMinor: 0 }],
  ];

  it.each(malformedGroups.map((legs) => [legs]))("rejects a malformed group: %j", (legs) => {
    expect(transferLegsByDirection(legs)).toBeNull();
  });
});
