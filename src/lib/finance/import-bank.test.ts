import { describe, expect, it } from "vitest";
import { parseBankAmount, parseBankCSV, parseBankDate } from "./import-bank";

describe("bank import", () => {
  it("reads common date styles day-first", () => {
    expect(parseBankDate("03/04/2026")).toBe("2026-04-03");
    expect(parseBankDate("3-4-26")).toBe("2026-04-03");
    // Month-name dates with hyphens, spaces and commas (HDFC / SBI statement style).
    expect(parseBankDate("03-Apr-2026")).toBe("2026-04-03");
    expect(parseBankDate("3-Apr-26")).toBe("2026-04-03");
    expect(parseBankDate("03 Apr 2026")).toBe("2026-04-03");
    expect(parseBankDate("3 April, 2026")).toBe("2026-04-03");
    expect(parseBankDate("31-Feb-2026")).toBeNull();
    expect(parseBankDate("03-Foo-2026")).toBeNull();
    expect(parseBankDate("03 Apr 2026")).toBe("2026-04-03");
    expect(parseBankDate("2026-04-03 10:15:00")).toBe("2026-04-03");
    expect(parseBankDate("31/02/2026")).toBeNull();
    expect(parseBankDate("soon")).toBeNull();
  });
  it("reads amounts with Indian grouping, symbols, Dr/Cr and parentheses", () => {
    expect(parseBankAmount("1,23,456.5")).toBe(12345650);
    expect(parseBankAmount("₹ 500")).toBe(50000);
    expect(parseBankAmount("(250.00)")).toBe(-25000);
    expect(parseBankAmount("500 Dr")).toBe(-50000);
    expect(parseBankAmount("500.25 Cr")).toBe(50025);
    expect(parseBankAmount("-12")).toBe(-1200);
    expect(parseBankAmount("abc")).toBeNull();
    expect(parseBankAmount("1.234")).toBeNull();
  });
  it("handles separate debit/credit columns and reports bad lines", () => {
    const csv = "Statement for X\nTxn Date,Narration,Withdrawal Amt.,Deposit Amt.,Balance\n03/04/2026,UPI-Swiggy,250.00,,1000\n04/04/2026,Salary,,50000.00,51000\nbad,Oops,1,,\n05/04/2026,Nothing,,,\n";
    const r = parseBankCSV(csv);
    expect(r.rows).toEqual([
      { date: "2026-04-03", amountMinor: -25000, payee: "UPI-Swiggy" },
      { date: "2026-04-04", amountMinor: 5000000, payee: "Salary" },
    ]);
    expect(r.skipped.map((s) => s.line)).toEqual([5, 6]);
  });
  it("handles a single signed amount column", () => {
    const r = parseBankCSV("Date,Description,Amount\n2026-04-03,Coffee,-120.50\n2026-04-04,Refund,\"1,000\"\n");
    expect(r.rows.map((x) => x.amountMinor)).toEqual([-12050, 100000]);
  });
  it("flags an unrecognised file", () => {
    expect(parseBankCSV("a,b,c\n1,2,3").unrecognised).toBe(true);
  });
});
