import { describe, expect, it } from "vitest";
import { itemPatchSchema, readEntry, siteOf, webLink } from "./lists-shared";

describe("list links", () => {
  it("keeps only http and https", () => {
    expect(webLink(" https://Example.com/a b ")).toBe("https://example.com/a%20b");
    expect(webLink("http://127.0.0.1/x")).toBe("http://127.0.0.1/x");
    for (const bad of ["javascript:alert(1)", "data:text/html,hi", "file:///etc/passwd", "atlas://reset", "intent://x", "//example.com", "watch", "", null, undefined, `https://example.com/${"x".repeat(2_000)}`]) expect(webLink(bad)).toBeNull();
  });
  it("tells a link from a name, and takes a link shared with words around it", () => {
    expect(readEntry("Casio F-91W")).toEqual({ title: "Casio F-91W", url: null });
    expect(readEntry("https://www.example.com/watch")).toEqual({ title: null, url: "https://www.example.com/watch" });
    expect(readEntry("www.example.com/watch")).toEqual({ title: null, url: "https://www.example.com/watch" });
    expect(readEntry("Look at this watch: https://example.com/w")).toEqual({ title: "Look at this watch:", url: "https://example.com/w" });
    expect(readEntry("javascript:alert(1)")).toEqual({ title: "javascript:alert(1)", url: null });
  });
  it("names the site", () => expect([siteOf("https://www.example.com/a"), siteOf("https://shop.example.com")]).toEqual(["example.com", "shop.example.com"]));
  it("refuses an unsafe link or an empty name when editing, and clears a link left blank", () => {
    for (const bad of [{}, { title: " " }, { url: "javascript:alert(1)" }, { url: "example" }]) expect(itemPatchSchema.safeParse(bad).success).toBe(false);
    expect(itemPatchSchema.parse({ url: " " })).toEqual({ url: null });
    expect(itemPatchSchema.parse({ title: " A ", note: "" })).toEqual({ title: "A", note: null });
  });
});
