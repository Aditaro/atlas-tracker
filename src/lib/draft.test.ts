import { describe, expect, it } from "vitest";
import { clearDraft, readDraft, saveDraft } from "./draft";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe("drafts", () => {
  const base = JSON.stringify({ body: "" });
  it("keeps edits, forgets unchanged forms, and clears", () => {
    const s = memory();
    saveDraft(s, "new", { id: "1", values: { body: "half a thou" }, base });
    expect(readDraft(s, "new")?.values).toEqual({ body: "half a thou" });
    expect(readDraft(s, "other")).toBeNull();
    saveDraft(s, "new", { id: "1", values: { body: "" }, base });
    expect(readDraft(s, "new")).toBeNull();
    saveDraft(s, "new", { id: "1", values: { body: "x" }, base });
    clearDraft(s, "new");
    expect(readDraft(s, "new")).toBeNull();
  });
  it("never breaks the form on bad or full storage", () => {
    const s = memory();
    for (const junk of ["{", "null", "[]", '{"id":1}']) { s.setItem("atlas-draft:new", junk); expect(readDraft(s, "new")).toBeNull(); }
    const full = { ...s, setItem: () => { throw new Error("quota"); } };
    expect(() => saveDraft(full, "new", { id: "1", values: { body: "x" }, base })).not.toThrow();
  });
});
