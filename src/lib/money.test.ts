import { describe, expect, it } from "vitest";

import {
  allocateMinor,
  decimalsForCurrency,
  formatMoney,
  netBalance,
  parseMoney,
  parseMoneyOrNull,
  parseMoneyOrThrow,
  percentOfMinor,
  sumMinor,
  toDecimalString,
} from "./money";

const minor = (input: string) => parseMoneyOrThrow(input);

describe("parseMoney — happy paths", () => {
  it("parses plain decimals", () => {
    expect(minor("12.34")).toBe(1234);
    expect(minor("0.01")).toBe(1);
    expect(minor("0")).toBe(0);
    expect(minor("0.00")).toBe(0);
    expect(minor("100")).toBe(10000);
    expect(minor("5.5")).toBe(550);
    expect(minor("5.")).toBe(500);
    expect(minor(".5")).toBe(50);
  });

  it("parses grouped thousands", () => {
    expect(minor("1,234.56")).toBe(123456);
    expect(minor("1,234")).toBe(123400);
    expect(minor("12,345,678.90")).toBe(1234567890);
  });

  it("parses signs, symbols, and whitespace", () => {
    expect(minor("-5")).toBe(-500);
    expect(minor("+5")).toBe(500);
    expect(minor("  12.34  ")).toBe(1234);
    expect(minor("£12.34")).toBe(1234);
    expect(minor("$1,000")).toBe(100000);
    expect(minor("-£12.34")).toBe(-1234);
    expect(minor("12.34€")).toBe(1234);
  });

  it("parses accounting-style negatives", () => {
    expect(minor("(12.34)")).toBe(-1234);
    expect(minor("(£1,000.00)")).toBe(-100000);
    // Both a minus and parentheses is a double negative.
    expect(minor("(-12.34)")).toBe(1234);
  });

  it("honours a non-2 minor-unit exponent", () => {
    expect(parseMoneyOrThrow("1234", { decimals: 0 })).toBe(1234); // JPY
    expect(parseMoneyOrThrow("1.234", { decimals: 3 })).toBe(1234); // KWD
    expect(decimalsForCurrency("JPY")).toBe(0);
    expect(decimalsForCurrency("KWD")).toBe(3);
    expect(decimalsForCurrency("GBP")).toBe(2);
    expect(decimalsForCurrency(undefined)).toBe(2);
  });
});

describe("parseMoney — the cases naive float implementations get wrong", () => {
  it("rounds half away from zero where scaling by 100 rounds down", () => {
    // Each of these is a value whose double is a hair below the .xx5 midpoint,
    // so `Math.round(parseFloat(x) * 100)` loses a penny.
    const naiveBreakers: Array<[string, number, number]> = [
      ["1.005", 100, 101],
      ["8.165", 816, 817],
      ["1.015", 101, 102],
      ["0.145", 14, 15],
      ["0.285", 28, 29],
      ["1.265", 126, 127],
      ["5.015", 501, 502],
      ["10.075", 1007, 1008],
      ["9.995", 999, 1000],
    ];
    for (const [input, naive, correct] of naiveBreakers) {
      expect(Math.round(parseFloat(input) * 100), `naive path for ${input}`).toBe(naive);
      expect(minor(input), `exact path for ${input}`).toBe(correct);
    }
    expect(minor("12.345")).toBe(1235);
  });

  it("does not rely on toFixed, which truncates these instead", () => {
    expect((2.675).toFixed(2)).toBe("2.67"); // the bug
    expect(minor("2.675")).toBe(268);
    expect((1.005).toFixed(2)).toBe("1.00"); // the bug
    expect(minor("1.005")).toBe(101);
    expect((8.165).toFixed(2)).toBe("8.16"); // the bug
    expect(minor("8.165")).toBe(817);
  });

  it("rounds negatives away from zero, symmetrically", () => {
    expect(minor("-12.345")).toBe(-1235);
    expect(minor("12.345") + minor("-12.345")).toBe(0);
    expect(minor("-0.005")).toBe(-1);
    expect(minor("0.005")).toBe(1);
  });

  it("keeps 0.1 + 0.2 exact", () => {
    expect(0.1 + 0.2).not.toBe(0.3); // the reason this module exists
    expect(sumMinor([minor("0.1"), minor("0.2")])).toBe(30);
    expect(toDecimalString(sumMinor([minor("0.1"), minor("0.2")]))).toBe("0.30");
    // A hundred tenths must be exactly £10.00, not £9.99 or £10.000000000000002.
    const hundredTenths = sumMinor(Array.from({ length: 100 }, () => minor("0.1")));
    expect(hundredTenths).toBe(1000);
    expect(formatMoney(hundredTenths, { currency: "GBP" })).toBe("£10.00");
  });

  it("never produces negative zero", () => {
    for (const input of ["-0", "-0.00", "-0.001", "(0.00)", "-0.0049"]) {
      const value = minor(input);
      expect(value).toBe(0);
      expect(Object.is(value, -0)).toBe(false);
      expect(formatMoney(value, { currency: "GBP" })).toBe("£0.00");
    }
    expect(formatMoney(-0, { currency: "GBP" })).toBe("£0.00");
    expect(Object.is(sumMinor([-0, 0]), -0)).toBe(false);
  });

  it("keeps very large values exact", () => {
    // 90071992547409.91 -> 9007199254740991 minor units = MAX_SAFE_INTEGER.
    expect(minor("90071992547409.91")).toBe(Number.MAX_SAFE_INTEGER);
    expect(minor("12345678901.23")).toBe(1234567890123);
    // Beyond MAX_SAFE_INTEGER, `Number` silently returns the wrong integer —
    // which is exactly why anything that large is refused rather than rounded.
    expect(Number("9007199254740993")).toBe(9007199254740992);
    expect(parseMoney("90071992547409.93").ok).toBe(false);
  });

  it("refuses values that cannot be represented exactly", () => {
    expect(parseMoney("999999999999999999")).toEqual({ ok: false, error: "out_of_range" });
    expect(parseMoney("-999999999999999999")).toEqual({ ok: false, error: "out_of_range" });
    expect(parseMoney("90071992547409.92")).toEqual({ ok: false, error: "out_of_range" });
  });

  it("rounds by the whole fractional tail, half away from zero", () => {
    expect(minor("0.4999999999")).toBe(50);
    expect(minor("0.0049999999")).toBe(0);
    expect(minor("1.9999")).toBe(200);
  });
});

describe("parseMoney — bad input", () => {
  it("reports empty input distinctly from garbage", () => {
    expect(parseMoney("")).toEqual({ ok: false, error: "empty" });
    expect(parseMoney("   ")).toEqual({ ok: false, error: "empty" });
    expect(parseMoney("£")).toEqual({ ok: false, error: "empty" });
    expect(parseMoney("abc")).toEqual({ ok: false, error: "malformed" });
  });

  it("rejects malformed numbers instead of silently coercing", () => {
    for (const bad of [
      "12.34.56",
      "1.2.3",
      "12abc",
      "--5",
      "1,23,4",
      ",123",
      "1,2345",
      "1.234,56", // European format is ambiguous — refuse rather than guess
      "12 34 x",
      ".",
      "-",
      "NaN",
      "Infinity",
      "1e3",
    ]) {
      expect(parseMoneyOrNull(bad), `expected ${bad} to be rejected`).toBeNull();
    }
  });

  it("does not treat non-strings as numbers", () => {
    expect(parseMoney(12.34 as unknown as string)).toEqual({ ok: false, error: "not_a_string" });
    expect(parseMoney(null as unknown as string).ok).toBe(false);
    expect(parseMoney(undefined as unknown as string).ok).toBe(false);
  });

  it("can reject extra precision instead of rounding", () => {
    expect(parseMoney("12.345", { rejectExtraPrecision: true })).toEqual({
      ok: false,
      error: "too_precise",
    });
    expect(parseMoney("12.34", { rejectExtraPrecision: true })).toEqual({ ok: true, minor: 1234 });
  });

  it("throws with a useful message via parseMoneyOrThrow", () => {
    expect(() => parseMoneyOrThrow("nope")).toThrow(/nope/);
    expect(() => parseMoneyOrThrow("")).toThrow(/empty/);
  });
});

describe("formatMoney", () => {
  it("formats with currency symbols and grouping", () => {
    expect(formatMoney(1234, { currency: "GBP" })).toBe("£12.34");
    expect(formatMoney(123456789, { currency: "USD" })).toBe("$1,234,567.89");
    expect(formatMoney(-1234, { currency: "EUR" })).toBe("-€12.34");
    expect(formatMoney(0, { currency: "GBP" })).toBe("£0.00");
    expect(formatMoney(5, { currency: "GBP" })).toBe("£0.05");
    expect(formatMoney(50, { currency: "GBP" })).toBe("£0.50");
  });

  it("pads sub-unit values correctly", () => {
    expect(formatMoney(1)).toBe("0.01");
    expect(formatMoney(10)).toBe("0.10");
    expect(formatMoney(100)).toBe("1.00");
    expect(formatMoney(-1)).toBe("-0.01");
  });

  it("respects zero-decimal and three-decimal currencies", () => {
    expect(formatMoney(1234, { currency: "JPY" })).toBe("¥1,234");
    expect(formatMoney(1234, { currency: "KWD" })).toBe("KWD 1.234");
  });

  it("supports accounting and sign display", () => {
    expect(formatMoney(-1234, { currency: "GBP", accounting: true })).toBe("(£12.34)");
    expect(formatMoney(1234, { currency: "GBP", accounting: true })).toBe("£12.34");
    expect(formatMoney(1234, { signDisplay: "always" })).toBe("+12.34");
    expect(formatMoney(0, { signDisplay: "always" })).toBe("0.00");
    expect(formatMoney(-1234, { signDisplay: "never" })).toBe("12.34");
    expect(formatMoney(123456, { grouping: false })).toBe("1234.56");
  });

  it("falls back to the ISO code for unknown currencies", () => {
    expect(formatMoney(1234, { currency: "XYZ" })).toBe("XYZ 12.34");
    expect(formatMoney(1234, { currency: "gbp" })).toBe("£12.34");
  });

  it("formats large values without scientific notation or float drift", () => {
    expect(formatMoney(Number.MAX_SAFE_INTEGER, { currency: "GBP" })).toBe("£90,071,992,547,409.91");
    expect(formatMoney(-Number.MAX_SAFE_INTEGER)).toBe("-90,071,992,547,409.91");
  });

  it("round-trips against parseMoney", () => {
    for (const value of [0, 1, -1, 99, 100, 12345, -678900, 1_000_000_00]) {
      expect(minor(toDecimalString(value))).toBe(value);
    }
  });

  it("rejects non-integer minor units loudly", () => {
    expect(() => formatMoney(12.5)).toThrow(/integer/);
    expect(() => formatMoney(NaN)).toThrow(/finite/);
    expect(() => formatMoney(Infinity)).toThrow(/finite/);
  });
});

describe("sumMinor", () => {
  it("sums exactly, including an empty list", () => {
    expect(sumMinor([])).toBe(0);
    expect(sumMinor([1, 2, 3])).toBe(6);
    expect(sumMinor([-500, 250, 250])).toBe(0);
  });

  it("stays exact where float summation would drift", () => {
    const pennies = Array.from({ length: 10000 }, () => 1);
    expect(sumMinor(pennies)).toBe(10000);
    const floats = pennies.reduce((a) => a + 0.01, 0);
    expect(floats).not.toBe(100); // the naive equivalent drifts
  });

  it("rejects non-integer inputs and unsafe totals", () => {
    expect(() => sumMinor([1.5])).toThrow(/integer/);
    expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow(/safe integer/);
  });
});

describe("netBalance", () => {
  it("splits inflow from outflow and applies the opening balance", () => {
    const result = netBalance([{ amountMinor: 5000 }, { amountMinor: -1250 }, { amountMinor: -750 }], 10000);
    expect(result).toEqual({
      inflowMinor: 5000,
      outflowMinor: -2000,
      netMinor: 3000,
      balanceMinor: 13000,
      count: 3,
    });
  });

  it("accepts bare numbers as well as entries", () => {
    expect(netBalance([100, -40]).netMinor).toBe(60);
  });

  it("nets a transfer pair to zero", () => {
    // Transfers are two rows sharing a transfer_group_id: -£50 out, +£50 in.
    const pair = [{ amountMinor: -5000 }, { amountMinor: 5000 }];
    expect(netBalance(pair).netMinor).toBe(0);
    expect(netBalance(pair).inflowMinor).toBe(5000);
    expect(netBalance(pair).outflowMinor).toBe(-5000);
  });

  it("handles an empty account", () => {
    expect(netBalance([])).toEqual({
      inflowMinor: 0,
      outflowMinor: 0,
      netMinor: 0,
      balanceMinor: 0,
      count: 0,
    });
    expect(netBalance([], 2500).balanceMinor).toBe(2500);
  });

  it("treats zero-amount rows as neither inflow nor outflow", () => {
    const result = netBalance([0, 0, 100]);
    expect(result.inflowMinor).toBe(100);
    expect(result.outflowMinor).toBe(0);
    expect(result.count).toBe(3);
  });

  it("keeps a negative balance negative, not negative-zero", () => {
    const result = netBalance([{ amountMinor: -1 }], 1);
    expect(result.balanceMinor).toBe(0);
    expect(Object.is(result.balanceMinor, -0)).toBe(false);
  });
});

describe("allocateMinor", () => {
  it("splits without losing or inventing a penny", () => {
    expect(allocateMinor(1000, 3)).toEqual([334, 333, 333]);
    expect(sumMinor(allocateMinor(1000, 3))).toBe(1000);
    expect(allocateMinor(1, 3)).toEqual([1, 0, 0]);
    expect(allocateMinor(-1000, 3)).toEqual([-334, -333, -333]);
    expect(sumMinor(allocateMinor(-1000, 3))).toBe(-1000);
    expect(allocateMinor(100, 1)).toEqual([100]);
  });

  it("rejects a nonsensical split", () => {
    expect(() => allocateMinor(100, 0)).toThrow(/positive integer/);
    expect(() => allocateMinor(100, 2.5)).toThrow(/positive integer/);
  });
});

describe("percentOfMinor", () => {
  it("rounds half away from zero without floats", () => {
    expect(percentOfMinor(1000, 50, 100)).toBe(500);
    expect(percentOfMinor(1001, 50, 100)).toBe(501); // 500.5 -> 501
    expect(percentOfMinor(-1001, 50, 100)).toBe(-501);
    expect(percentOfMinor(333, 1, 3)).toBe(111);
    expect(percentOfMinor(100, 1, 3)).toBe(33);
    expect(percentOfMinor(0, 99, 100)).toBe(0);
  });

  it("rejects a zero denominator", () => {
    expect(() => percentOfMinor(100, 1, 0)).toThrow(/non-zero/);
  });
});

describe("Indian (lakh/crore) grouping", () => {
  it("parses Indian-grouped input", () => {
    expect(parseMoneyOrThrow("1,23,456.78")).toBe(12345678);
    expect(parseMoneyOrThrow("12,34,567")).toBe(123456700);
    expect(parseMoneyOrThrow("₹1,00,000")).toBe(10000000);
    // A crore.
    expect(parseMoneyOrThrow("1,00,00,000")).toBe(1000000000);
  });

  it("still parses western grouping, which agrees below six digits", () => {
    expect(parseMoneyOrThrow("1,234.56")).toBe(123456);
    expect(parseMoneyOrThrow("123,456.78")).toBe(12345678);
  });

  it("rejects grouping that is neither convention", () => {
    for (const bad of ["1,23,4", ",123", "1,2345", "12,3,456", "1,,234"]) {
      expect(parseMoney(bad).ok, bad).toBe(false);
    }
  });

  it("formats INR with lakh/crore separators by default", () => {
    expect(formatMoney(12345678, { currency: "INR" })).toBe("₹1,23,456.78");
    expect(formatMoney(1000000000, { currency: "INR" })).toBe("₹1,00,00,000.00");
    // Below six digits the two conventions coincide.
    expect(formatMoney(123456, { currency: "INR" })).toBe("₹1,234.56");
  });

  it("leaves other currencies on western grouping", () => {
    expect(formatMoney(12345678, { currency: "USD" })).toBe("$123,456.78");
    expect(formatMoney(12345678, { currency: "GBP" })).toBe("£123,456.78");
  });

  it("honours an explicit style over the currency default", () => {
    expect(
      formatMoney(12345678, { currency: "INR", groupingStyle: "western" }),
    ).toBe("₹123,456.78");
    expect(
      formatMoney(12345678, { currency: "USD", groupingStyle: "indian" }),
    ).toBe("$1,23,456.78");
  });

  it("round-trips Indian-formatted output back through the parser", () => {
    for (const minor of [1, 99, 123456, 12345678, 1000000000, 987654321]) {
      const text = formatMoney(minor, { currency: "INR" });
      expect(parseMoneyOrThrow(text), text).toBe(minor);
    }
  });
});
