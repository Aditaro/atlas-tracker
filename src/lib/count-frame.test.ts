import { describe, expect, it } from "vitest";
import { countFrame } from "@/lib/count-frame";

describe("countFrame", () => {
  it("starts at nothing and ends on exactly what was written", () => {
    for (const text of ["₹2,43,936", "86%", "8,492.5 kg", "-₹1,189.50", "Day", "0", "1.250"]) expect(countFrame(text, null, 1)).toBe(text);
    expect(countFrame("₹2,43,936", null, 0)).toBe("₹0");
    expect(countFrame("8,492.5 kg", null, 0)).toBe("0.0 kg");
    expect(countFrame("-₹1,189.50", null, 0)).toBe("-₹0.00");
  });
  it("keeps the commas where that amount has them", () => {
    expect(countFrame("₹2,43,936", null, 0.5)).toBe("₹1,21,968");
    expect(countFrame("₹2,43,936", null, 0.1)).toBe("₹24,394");
    expect(countFrame("₹2,000", null, 0.25)).toBe("₹500");
    expect(countFrame("8,492.5 kg", null, 0.01)).toBe("84.9 kg");
  });
  it("goes from what was there before, up or down", () => {
    expect(countFrame("14", "10", 0.5)).toBe("12");
    expect(countFrame("₹900", "₹1,000", 0.5)).toBe("₹950");
    expect(countFrame("₹900", "₹1,000", 0)).toBe("₹1000");
  });
});
