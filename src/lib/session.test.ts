import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { signSession, signTwoFactorPending, verifySession, verifyTwoFactorPending } from "./session";

const originalSecret = process.env.SESSION_SECRET;
beforeEach(() => {
  process.env.SESSION_SECRET = "test-session-secret-that-is-long-enough";
});

afterEach(() => {
  process.env.SESSION_SECRET = originalSecret;
});

describe("session token purposes", () => {
  it("accepts an ordinary app session", async () => {
    await expect(verifySession(await signSession({ userId: "user-1" }))).resolves.toEqual({ userId: "user-1" });
  });

  it("never treats a pending two-factor token as an app session", async () => {
    const pending = await signTwoFactorPending({ userId: "user-1" });
    await expect(verifySession(pending)).resolves.toBeNull();
    await expect(verifyTwoFactorPending(pending)).resolves.toEqual({ userId: "user-1", purpose: "two_factor" });
  });
});
