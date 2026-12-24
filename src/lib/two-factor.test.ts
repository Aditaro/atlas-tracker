import { describe, expect, it } from "vitest";

import { decryptTotpSecret, encryptTotpSecret, normaliseRecoveryCode, totpCode, verifyTotp } from "./two-factor";

const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("two-factor primitives", () => {
  it("produces the RFC 6238 six-digit TOTP vector", () => {
    expect(totpCode(RFC_SECRET, 59)).toBe("287082");
  });

  it("accepts only the adjacent clock window", () => {
    expect(verifyTotp(RFC_SECRET, "287082", 59)).toBe(true);
    expect(verifyTotp(RFC_SECRET, "287082", 119)).toBe(false);
  });

  it("encrypts the stored seed and normalises recovery input", () => {
    const previous = process.env.TOTP_ENCRYPTION_KEY;
    process.env.TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const encrypted = encryptTotpSecret(RFC_SECRET);
    expect(encrypted).not.toContain(RFC_SECRET);
    expect(decryptTotpSecret(encrypted)).toBe(RFC_SECRET);
    expect(normaliseRecoveryCode("abcd-2345 efgh")).toBe("ABCD2345EFGH");
    if (previous === undefined) delete process.env.TOTP_ENCRYPTION_KEY;
    else process.env.TOTP_ENCRYPTION_KEY = previous;
  });
});
