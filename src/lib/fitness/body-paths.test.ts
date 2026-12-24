import { describe, expect, it } from "vitest";
import {
  BODY_PATHS,
  BODY_VIEW_BOX,
  SILHOUETTE_PATHS,
  type BodyView,
} from "./body-paths";

const views: BodyView[] = ["front", "back"];

describe("body path geometry", () => {
  it("provides a positive view box for both views", () => {
    for (const view of views) {
      const box = BODY_VIEW_BOX[view];
      expect(box.width).toBeGreaterThan(0);
      expect(box.height).toBeGreaterThan(0);
      expect(Number.isFinite(box.x)).toBe(true);
      expect(Number.isFinite(box.y)).toBe(true);
    }
  });

  it("contains non-empty SVG paths for every muscle and silhouette", () => {
    for (const view of views) {
      const muscles = Object.values(BODY_PATHS[view]);
      expect(muscles.length).toBeGreaterThan(0);
      expect(SILHOUETTE_PATHS[view].length).toBeGreaterThan(0);

      for (const paths of [...muscles, SILHOUETTE_PATHS[view]]) {
        expect(paths.length).toBeGreaterThan(0);
        for (const path of paths) expect(path).toMatch(/^M/);
      }
    }
  });
});
