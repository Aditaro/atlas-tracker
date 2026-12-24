import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { settle } from "./settle";

const logErrorMock = vi.hoisted(() => vi.fn());
vi.mock("./app-log", () => ({ logError: logErrorMock }));

beforeEach(() => logErrorMock.mockResolvedValue(undefined));
afterEach(() => {
  vi.restoreAllMocks();
  logErrorMock.mockReset();
});

describe("settle", () => {
  it("returns the value when the load succeeds", async () => {
    expect(await settle("ok", Promise.resolve(42))).toBe(42);
  });

  it("returns null and logs the labelled error when the load rejects", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await settle("money", Promise.reject(new Error("boom")))).toBeNull();
    expect(log).toHaveBeenCalledWith("[section:money] failed to load", expect.any(Error));
  });

  it("returns null when diagnostic logging also fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    logErrorMock.mockRejectedValueOnce(new Error("log failed"));
    await expect(settle("money", Promise.reject(new Error("boom")))).resolves.toBeNull();
  });

  it("keeps independent loads independent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const [a, b] = await Promise.all([
      settle("a", Promise.reject(new Error("x"))),
      settle("b", Promise.resolve("fine")),
    ]);
    expect([a, b]).toEqual([null, "fine"]);
  });
});
