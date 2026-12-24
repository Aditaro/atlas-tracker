import { describe, expect, it } from "vitest";
import { safeLoginRedirect } from "./login-redirect";

describe("safeLoginRedirect", () => {
  it("keeps an internal path", () => {
    expect(safeLoginRedirect("/finance?range=month")).toBe("/finance?range=month");
  });

  it.each([null, "", "https://example.com", "//example.com", "javascript:alert(1)", "/\\example.com"]) (
    "rejects an unsafe return target: %s",
    (value) => expect(safeLoginRedirect(value)).toBe("/"),
  );
});
