import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { MODULES } from "./modules";

it("every part of Atlas has its row in docs/checklist.md", () => {
  const rows = readFileSync("docs/checklist.md", "utf8").split("\n").filter((l) => l.startsWith("| ")).map((l) => l.split("|")[1].trim());
  expect(Object.values(MODULES).map((m) => m.label).filter((label) => !rows.includes(label))).toEqual([]);
});
