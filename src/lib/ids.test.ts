import { describe, expect, it } from "vitest";

import { isUuid, isUuidV7, newId, newIdempotencyKey, timestampFromId } from "./ids";

function busyWaitMs(ms: number): void {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    /* spin — we need real clock movement, not a fake timer */
  }
}

describe("newId", () => {
  it("returns a well-formed UUIDv7", () => {
    const id = newId();
    expect(isUuid(id)).toBe(true);
    expect(isUuidV7(id)).toBe(true);
    expect(id).toHaveLength(36);
    // Version nibble is 7 and the variant is RFC 4122.
    expect(id[14]).toBe("7");
    expect("89ab").toContain(id[19]);
  });

  it("is unique across a large batch", () => {
    const ids = Array.from({ length: 20000 }, newId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("is lowercase and hyphenated consistently", () => {
    const id = newId();
    expect(id).toBe(id.toLowerCase());
    expect(id.split("-").map((p) => p.length)).toEqual([8, 4, 4, 4, 12]);
  });
});

describe("time ordering", () => {
  it("sorts lexicographically in creation order within a single millisecond", () => {
    // The interesting case: thousands of IDs minted faster than the clock ticks.
    // A naive v7 implementation that only uses the millisecond timestamp
    // produces ties here and loses the ordering; a counter-backed one does not.
    const ids = Array.from({ length: 10000 }, newId);
    expect([...ids].sort()).toEqual(ids);
  });

  it("sorts across millisecond boundaries", () => {
    const batches: string[] = [];
    for (let i = 0; i < 5; i++) {
      batches.push(newId(), newId(), newId());
      busyWaitMs(2);
    }
    expect([...batches].sort()).toEqual(batches);
  });

  it("orders IDs minted in different batches by their embedded timestamp", () => {
    const before = newId();
    busyWaitMs(5);
    const after = newId();
    expect(before < after).toBe(true);
    expect(timestampFromId(after)).toBeGreaterThan(timestampFromId(before) - 1);
    expect(timestampFromId(after)).toBeGreaterThanOrEqual(timestampFromId(before));
  });

  it("embeds the current wall clock", () => {
    const now = Date.now();
    const ts = timestampFromId(newId());
    expect(Math.abs(ts - now)).toBeLessThan(2000);
  });

  it("keeps binary sort order identical to string sort order", () => {
    // Postgres stores uuid as 16 bytes; string sort must match byte sort or
    // "ORDER BY id" stops meaning "newest last".
    const ids = Array.from({ length: 500 }, () => {
      busyWaitMs(0);
      return newId();
    });
    const asBytes = ids.map((id) => id.replace(/-/g, ""));
    expect([...asBytes].sort()).toEqual(asBytes);
  });
});

describe("newIdempotencyKey", () => {
  it("returns a distinct UUID every call", () => {
    const keys = Array.from({ length: 1000 }, newIdempotencyKey);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys.slice(0, 20)) expect(isUuidV7(key)).toBe(true);
  });

  it("never collides with record IDs", () => {
    const mixed = [
      ...Array.from({ length: 500 }, newId),
      ...Array.from({ length: 500 }, newIdempotencyKey),
    ];
    expect(new Set(mixed).size).toBe(1000);
  });
});

describe("validation helpers", () => {
  it("rejects non-UUID values", () => {
    for (const value of ["", "abc", null, undefined, 42, {}, "not-a-uuid-at-all", "------------------------------------"]) {
      expect(isUuid(value)).toBe(false);
      expect(isUuidV7(value)).toBe(false);
    }
  });

  it("rejects a valid UUID of the wrong version", () => {
    const v4 = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
    expect(isUuid(v4)).toBe(true);
    expect(isUuidV7(v4)).toBe(false);
    expect(() => timestampFromId(v4)).toThrow(/UUIDv7/);
  });

  it("decodes a known timestamp", () => {
    // 0x018f0d1e2c00 ms since the epoch, encoded in the first 48 bits.
    const id = "018f0d1e-2c00-7000-8000-000000000000";
    expect(isUuidV7(id)).toBe(true);
    expect(timestampFromId(id)).toBe(0x018f0d1e2c00);
  });
});
