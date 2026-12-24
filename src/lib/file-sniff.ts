type Accepted = { kind: "photo" | "audio"; mime: string };

const ascii = (b: Uint8Array, from: number, s: string) => [...s].every((c, i) => b[from + i] === c.charCodeAt(0));

/**
 * Decide what an upload really is from its first bytes, never from the
 * client-claimed type or file name. Only formats a browser can show or play are
 * accepted; anything else (SVG, HTML, executables…) returns null.
 */
export function sniffFile(b: Uint8Array): Accepted | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: "photo", mime: "image/jpeg" };
  if (b[0] === 0x89 && ascii(b, 1, "PNG\r\n\x1a\n")) return { kind: "photo", mime: "image/png" };
  if (ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP")) return { kind: "photo", mime: "image/webp" };
  if (ascii(b, 0, "RIFF") && ascii(b, 8, "WAVE")) return { kind: "audio", mime: "audio/wav" };
  if (ascii(b, 0, "OggS")) return { kind: "audio", mime: "audio/ogg" };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: "audio", mime: "audio/webm" };
  if (ascii(b, 4, "ftyp")) return ["M4A ", "M4B ", "mp42", "isom", "iso2", "iso5", "iso6", "dash"].some((brand) => ascii(b, 8, brand)) ? { kind: "audio", mime: "audio/mp4" } : null;
  if (ascii(b, 0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { kind: "audio", mime: "audio/mpeg" };
  return null;
}

export const MAX_PHOTO_BYTES = 8_000_000;
export const MAX_AUDIO_BYTES = 20_000_000;

/** Parse an HTTP Range header ("bytes=0-99") against a size; null = serve whole, "bad" = 416. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null | "bad" {
  if (!header) return null;
  const m = header.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (m[1] === "" && m[2] === "")) return "bad";
  let start: number, end: number;
  if (m[1] === "") { const n = Number(m[2]); start = Math.max(0, size - n); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1); }
  return start > end || start >= size ? "bad" : { start, end };
}
