import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { fileBlobs, files } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { parseRange } from "@/lib/file-sniff";
import { isUuid } from "@/lib/ids";

/**
 * Serve one of the signed-in user's files. The type comes from what was
 * sniffed at upload (never from the request), `nosniff` stops a browser
 * second-guessing it, `no-cache` makes it ask here before showing a copy it kept
 * (so signing out ends access), and Range support lets audio seek (Safari requires it).
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const etag = `"${id}"`; // a file never changes once saved
  if (request.headers.get("if-none-match") === etag) {
    const [mine] = await db.select({ id: files.id }).from(files).where(and(eq(files.id, id), eq(files.userId, user.id))).limit(1);
    if (mine) return new Response(null, { status: 304, headers: { etag, "cache-control": "private, no-cache" } });
  }
  const [row] = await db.select({ mime: files.mime, size: files.sizeBytes, data: fileBlobs.data }).from(files)
    .innerJoin(fileBlobs, eq(fileBlobs.fileId, files.id)).where(and(eq(files.id, id), eq(files.userId, user.id))).limit(1);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const headers: Record<string, string> = {
    "content-type": row.mime, "x-content-type-options": "nosniff", "cache-control": "private, no-cache", etag,
    "accept-ranges": "bytes", "content-security-policy": "default-src 'none'; sandbox",
  };
  const range = parseRange(request.headers.get("range"), row.data.length);
  if (range === "bad") return new Response(null, { status: 416, headers: { "content-range": `bytes */${row.data.length}` } });
  if (range) {
    const part = row.data.subarray(range.start, range.end + 1);
    return new Response(new Uint8Array(part), { status: 206, headers: { ...headers, "content-range": `bytes ${range.start}-${range.end}/${row.data.length}`, "content-length": String(part.length) } });
  }
  return new Response(new Uint8Array(row.data), { headers: { ...headers, "content-length": String(row.data.length) } });
}
