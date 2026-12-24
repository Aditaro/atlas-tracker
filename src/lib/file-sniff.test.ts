import { describe, expect, it } from "vitest";
import { parseRange, sniffFile } from "./file-sniff";

const bytes = (...v: (number | string)[]) => new Uint8Array(v.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));
const pad = (b: Uint8Array) => { const o = new Uint8Array(Math.max(16, b.length)); o.set(b); return o; };

describe("sniffFile", () => {
  it("recognises photos and audio by signature", () => {
    expect(sniffFile(pad(bytes(0xff, 0xd8, 0xff, 0xe0)))).toEqual({ kind: "photo", mime: "image/jpeg" });
    expect(sniffFile(pad(bytes(0x89, "PNG\r\n\x1a\n")))?.mime).toBe("image/png");
    expect(sniffFile(pad(bytes("RIFF", 0, 0, 0, 0, "WEBP")))?.mime).toBe("image/webp");
    expect(sniffFile(pad(bytes("RIFF", 0, 0, 0, 0, "WAVE")))?.kind).toBe("audio");
    expect(sniffFile(pad(bytes(0x1a, 0x45, 0xdf, 0xa3)))?.mime).toBe("audio/webm");
    expect(sniffFile(pad(bytes("OggS")))?.mime).toBe("audio/ogg");
    expect(sniffFile(pad(bytes(0, 0, 0, 24, "ftypM4A ")))?.mime).toBe("audio/mp4");
  });
  it("rejects scripts, SVG, executables and tiny files", () => {
    expect(sniffFile(pad(bytes("<svg xmlns")))).toBeNull();
    expect(sniffFile(pad(bytes("<html><script>")))).toBeNull();
    expect(sniffFile(pad(bytes("MZ")))).toBeNull();
    expect(sniffFile(bytes(0xff, 0xd8, 0xff))).toBeNull();
    expect(sniffFile(pad(bytes(0, 0, 0, 24, "ftypheic")))).toBeNull();
    for (const brand of ["iso5", "iso6", "dash", "M4B "]) expect(sniffFile(pad(bytes(0, 0, 0, 24, `ftyp${brand}`)))?.mime).toBe("audio/mp4");
  });
});

describe("parseRange", () => {
  it("handles open, closed, suffix and invalid ranges", () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=0-999", 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange("bytes=100-", 100)).toBe("bad");
    expect(parseRange("bytes=5-2", 100)).toBe("bad");
    expect(parseRange("items=1-2", 100)).toBe("bad");
  });
});
