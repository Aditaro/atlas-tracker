import { describe, expect, it } from "vitest";

import { STORAGE_DAYS, storageCutoff } from "./storage";

describe("storageCutoff", () => {
  it("keeps today and the requested number of days, including leap days", () => {
    expect(storageCutoff("2026-12-24", 7)).toBe("2026-12-18");
    expect(storageCutoff("2026-12-24", 30)).toBe("2026-11-25");
    expect(storageCutoff("2024-03-01", 30)).toBe("2024-02-01");
  });

  it("returns no cutoff when storage is off", () => {
    expect(storageCutoff("2026-12-24", 0)).toBeNull();
  });

  it("offers only the supported settings", () => {
    expect(STORAGE_DAYS).toEqual([7, 14, 30, 90, 0]);
  });
});
