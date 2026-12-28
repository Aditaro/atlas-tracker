import { expect, it } from "vitest";
import { historyLabel } from "./history-label";

it("only claims the days since the habit began", () => {
  const today = "2026-12-28"; // a Monday
  expect(historyLabel("2026-12-28", today, 30)).toBe("Started today");
  expect(historyLabel("2026-12-27", today, 30)).toBe("Since yesterday");
  expect(historyLabel("2026-12-22", today, 30)).toBe("Since Tuesday");
  expect(historyLabel("2026-12-21", today, 30)).toBe("Since 21 Dec");
  expect(historyLabel("2025-12-30", today, 365)).toBe("Since 30 Dec 2025");
  expect(historyLabel("2026-11-29", today, 30)).toBe("Last 30 days");
});
