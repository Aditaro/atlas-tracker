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

import { linkWikilinks, noteInputSchema } from "./notes";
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
