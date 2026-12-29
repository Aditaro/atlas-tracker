import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { MODULES } from "@/config/modules";
import { GUIDE_GROUPS, HELP, PLANS, TYPED } from "./guide";
import { readQuick } from "./quick-parse";

const parts = GUIDE_GROUPS.flatMap((g) => g.parts);
const links = [...parts.flatMap((p) => p.examples), ...PLANS.flatMap((p) => p.steps.flatMap((s) => s.link ?? [])), ...HELP.flatMap((h) => h.link ?? [])];

it("covers every part of Atlas once", () => {
  const keys = parts.map((p) => p.key);
  expect(Object.keys(MODULES).filter((key) => key !== "events" && !keys.includes(key))).toEqual([]); // events are in Calendar
  expect(new Set(keys).size).toBe(keys.length);
});

it("only links to pages there are", () => {
  const missing = links.map((l) => l.href.replace(/[?#].*/, "")).filter((path) => !["(app)", ""].some((group) => existsSync(`src/app/${group}${path}/page.tsx`)));
  expect(missing).toEqual([]);
});

it("the lines it says you can type mean what it says", () => {
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const ctx = {
    today: "2026-12-29", currency: "INR",
    accounts: [{ id: id(1), name: "HDFC Savings", type: "savings" }, { id: id(2), name: "HDFC Regalia", type: "credit_card" }],
    choices: { investments: [{ id: id(3), name: "Nifty index" }], budgets: [] },
    habits: [{ id: id(4), name: "Walk 10,000 steps", targetValue: 10_000, unit: "steps", value: 0 }],
    measures: [{ id: id(5), name: "Weight", unit: "kg", value: null }],
  } as unknown as Parameters<typeof readQuick>[1];
  expect(TYPED.map((t) => [t.line, readQuick(t.line, ctx, id(9))[0]?.kind])).toEqual(TYPED.map((t) => [t.line, t.kind]));
});
