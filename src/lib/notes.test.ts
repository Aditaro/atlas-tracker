import { describe, expect, it } from "vitest";
import { wikilinkTargets } from "./notes";

describe("wikilinkTargets", () => {
  it("reads targets, aliases and duplicate links", () => {
    expect(
      wikilinkTargets("See [[One]], [[Two | displayed]], then [[One]]."),
    ).toEqual(["One", "Two"]);
  });

  it("does not create empty links", () => {
    expect(wikilinkTargets("[[ ]] and ordinary markdown [text](url)"))
      .toEqual([]);
  });
});

import { linkWikilinks, noteInputSchema, plainLines } from "./notes";
describe("note links and tags", () => {
  it("links resolved titles and leaves others as text", () => {
    const ids = new Map([["Alpha", "id-1"]]);
    expect(linkWikilinks("See [[Alpha]] and [[Alpha|the first]] and [[Missing]].", ids)).toBe("See [Alpha](/notes/id-1) and [the first](/notes/id-1) and Missing.");
  });
  it("cleans tags and bounds mood/energy", () => {
    const ok = noteInputSchema.parse({ title: "x", bodyMd: "", tags: "Work/Projects, #idea, idea", mood: 4, energy: null });
    expect(ok.tags).toEqual(["work/projects", "idea"]);
    expect(noteInputSchema.safeParse({ title: "x", bodyMd: "", mood: 6 }).success).toBe(false);
  });
});

describe("plainLines", () => {
  it("reads as words: paragraphs joined, lists apart, marks gone", () => {
    expect(plainLines("# Trip\n\nPack **light** and\nsee [[Packing list|the list]].\n\n- [ ] *Tickets*, `now`\n- [maps](https://x.y)\n\n---\n```sql\nselect 1\n```\n> snake_case_stays"))
      .toEqual(["Pack light and see the list.", "Tickets, now", "maps", "snake_case_stays"]);
  });
  it("skips a prompt to reach the answer, and keeps headings when that is all there is", () => {
    expect(plainLines("## What happened?\n\nA long walk.\n")).toEqual(["A long walk."]);
    expect(plainLines("## What happened?\n\n")).toEqual(["What happened?"]);
    expect(plainLines("")).toEqual([]);
  });
  it("reads a table by its cells", () => {
    expect(plainLines("| a | b |\n|---|:-:|\n| 1 | 2 |")).toEqual(["a, b", "1, 2"]);
  });
});
