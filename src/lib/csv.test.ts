import { describe, expect, it } from "vitest";
import { csvCell } from "./csv";

describe("csvCell", () => {
  it("keeps numeric values usable in a spreadsheet", () => {
    expect(csvCell(-123.45)).toBe("-123.45");
    expect(csvCell("-123.45")).toBe("-123.45");
  });

  it("neutralises formula-like text", () => {
    expect(csvCell("=HYPERLINK(\"https://bad.example\")")).toBe(
      `"'=HYPERLINK(\"\"https://bad.example\"\")"`,
    );
    expect(csvCell("+cmd")).toBe("'+cmd");
    expect(csvCell("@formula")).toBe("'@formula");
    expect(csvCell("-not-a-number")).toBe("'-not-a-number");
  });

  it("quotes CSV delimiters and preserves empty values", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell(null)).toBe("");
  });
});
