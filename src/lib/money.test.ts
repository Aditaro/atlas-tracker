import { describe, expect, it } from "vitest";

import {
  formatMoney,
  parseMoney,
  parseMoneyOrNull,
  sumMinor,
  toDecimalString,
} from "./money";

const minor = (input: string) => { const read = parseMoneyOrNull(input); if (read === null) throw new Error(`${input} isn't an amount`); return read; };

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
    expect(minor("(£1,000)")).toBe(-100000);
    // Both a minus and parentheses is a double negative.
    expect(minor("(-12.34)")).toBe(1234);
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
    // A hundred tenths must be exactly £10, not £9.99 or £100000000000002.
    const hundredTenths = sumMinor(Array.from({ length: 100 }, () => minor("0.1")));
    expect(hundredTenths).toBe(1000);
    expect(formatMoney(hundredTenths, { currency: "GBP" })).toBe("£10");
  });

  it("never produces negative zero", () => {
    for (const input of ["-0", "-0.00", "-0.001", "(0.00)", "-0.0049"]) {
      const value = minor(input);
      expect(value).toBe(0);
      expect(Object.is(value, -0)).toBe(false);
      expect(formatMoney(value, { currency: "GBP" })).toBe("£0");
    }
    expect(formatMoney(-0, { currency: "GBP" })).toBe("£0");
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
});

describe("formatMoney", () => {
  it("formats with currency symbols and grouping", () => {
    expect(formatMoney(1234, { currency: "GBP" })).toBe("£12.34");
    expect(formatMoney(123456789, { currency: "USD" })).toBe("$1,234,567.89");
    expect(formatMoney(-1234, { currency: "EUR" })).toBe("-€12.34");
    expect(formatMoney(0, { currency: "GBP" })).toBe("£0");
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

describe("Indian (lakh/crore) grouping", () => {

  it("rejects grouping that is neither convention", () => {
    for (const bad of ["1,23,4", ",123", "1,2345", "12,3,456", "1,,234"]) {
      expect(parseMoney(bad).ok, bad).toBe(false);
    }
  });

  it("formats INR with lakh/crore separators by default", () => {
    expect(formatMoney(12345678, { currency: "INR" })).toBe("₹1,23,456.78");
    expect(formatMoney(1000000000, { currency: "INR" })).toBe("₹1,00,00,000");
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
});
