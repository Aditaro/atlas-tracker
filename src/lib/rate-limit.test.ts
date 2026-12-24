import { beforeEach, describe, expect, it } from "vitest";
import {
  __resetRateLimits,
  checkRateLimit,
  clearRateLimit,
} from "./rate-limit";

describe("rate limiting", () => {
  beforeEach(() => __resetRateLimits());

  it("allows the first eight attempts and blocks the ninth", () => {
    for (let i = 0; i < 8; i++) {
      expect(checkRateLimit("a").allowed, `attempt ${i + 1}`).toBe(true);
    }
    const blocked = checkRateLimit("a");
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("keeps separate counts per key", () => {
    for (let i = 0; i < 9; i++) checkRateLimit("a");
    expect(checkRateLimit("b").allowed).toBe(true);
  });

  it("stays blocked for the whole block window", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 9; i++) checkRateLimit("a", t0);
    expect(checkRateLimit("a", t0 + 14 * 60 * 1000).allowed).toBe(false);
    // Past the block the window has also rolled over, so it starts fresh.
    expect(checkRateLimit("a", t0 + 31 * 60 * 1000).allowed).toBe(true);
  });

  it("rolls the window over once it has elapsed", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 8; i++) checkRateLimit("a", t0);
    expect(checkRateLimit("a", t0 + 16 * 60 * 1000).allowed).toBe(true);
  });

  it("resets the count after a successful login", () => {
    for (let i = 0; i < 8; i++) checkRateLimit("a");
    clearRateLimit("a");
    for (let i = 0; i < 8; i++) {
      expect(checkRateLimit("a").allowed).toBe(true);
    }
  });
});
