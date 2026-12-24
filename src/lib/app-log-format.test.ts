import { describe, expect, it } from "vitest";

import { formatLogMessage } from "./app-log-format";

describe("formatLogMessage", () => {
  it("formats Errors and truncates messages to 500 characters", () => {
    expect(formatLogMessage(new TypeError("boom"))).toBe("TypeError: boom");
    expect(formatLogMessage(new Error("Failed query: insert into notes values ($1)\nparams: my secret,\nparams: more"))).toBe("Error: Failed query: insert into notes values ($1)");
    expect(formatLogMessage("x".repeat(600))).toHaveLength(500);
  });
});
