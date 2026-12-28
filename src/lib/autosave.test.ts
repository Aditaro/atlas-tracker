import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { autosave } from "./autosave";

describe("autosave", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("typing a time key by key saves once, after a pause or on leaving the field", async () => {
    const sent: string[] = [];
    const a = autosave<string>(async (v) => { sent.push(v); return true; });
    a.set("07:03", true); await vi.advanceTimersByTimeAsync(300);
    a.set("07:30", true); await vi.advanceTimersByTimeAsync(999);
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toEqual(["07:30"]);
    a.set("08:00", true);
    expect(await a.flush()).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent).toEqual(["07:30", "08:00"]);
    expect(await a.flush()).toBeNull();
  });

  it("never sends two at once, and ends on the newest", async () => {
    const sent: string[] = []; let running = 0, most = 0;
    const a = autosave<string>(async (v) => { most = Math.max(most, ++running); await new Promise((r) => setTimeout(r, 50)); running--; sent.push(v); return true; });
    a.set("07:00", false); a.set("08:00", false); a.set("09:00", false);
    await vi.advanceTimersByTimeAsync(500);
    expect([sent, most]).toEqual([["07:00", "09:00"], 1]);
  });

  it("forgets a half erased time, and carries on after a failure", async () => {
    const sent: string[] = [];
    const a = autosave<string>(async (v) => { sent.push(v); return v !== "bad"; });
    a.set("07:00", true); a.drop(); await vi.advanceTimersByTimeAsync(2000);
    expect(sent).toEqual([]);
    a.set("bad", true); expect(await a.flush()).toBe(false);
    a.set("07:10", true); expect(await a.flush()).toBe(true);
  });
});
