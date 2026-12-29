import { expect, test } from "vitest";
import { copyLate, type Copy } from "@/components/settings/use-copies";

const day = 86_400_000, now = 100 * day, copy: Copy = { on: true, drive: true, at: now - 8 * day, failed: true, busy: false };

test("Home speaks up only when the copy has failed for a week", () => {
  expect(copyLate(copy, now)).toBe(true);
  expect(copyLate({ ...copy, at: now - 6 * day }, now)).toBe(false);
  expect(copyLate({ ...copy, failed: false }, now)).toBe(false); // Atlas simply wasn't opened, so there was nothing new
  expect(copyLate({ on: false }, now)).toBe(false);
});
