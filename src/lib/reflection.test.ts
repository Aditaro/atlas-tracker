import { describe, expect, it } from "vitest";
import { dailyReflectionPrompts, promptTemplate, weeklyReviewTemplate } from "./reflection";

describe("reflection prompts", () => {
  it("chooses a stable daily prompt set", () => {
    expect(dailyReflectionPrompts("2026-09-08")).toEqual(dailyReflectionPrompts("2026-09-08"));
  });

  it("creates editable markdown rather than a separate data format", () => {
    expect(promptTemplate(dailyReflectionPrompts("2026-09-08"))).toContain("## ");
    expect(weeklyReviewTemplate("2026-09-07")).toContain("One plan to keep or change");
  });
});
