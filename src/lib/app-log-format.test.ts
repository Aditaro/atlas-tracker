import { describe, expect, it } from "vitest";

import { formatLogMessage } from "./app-log-format";

describe("formatLogMessage", () => {
  it("formats Errors and truncates messages to 500 characters", () => {
    expect(formatLogMessage(new TypeError("boom"))).toBe("TypeError: boom");
    expect(formatLogMessage("x".repeat(600))).toHaveLength(500);
  });
});
