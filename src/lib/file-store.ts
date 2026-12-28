import "server-only";

import { db } from "@/db";
import { fileBlobs, files } from "@/db/schema";
import { MAX_AUDIO_BYTES, MAX_PHOTO_BYTES, sniffFile } from "@/lib/file-sniff";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type StoredFile = { id: string } | { error: string; status: number };

/**
 * Validate an uploaded File by its bytes and store it (metadata + blob) inside
 * the caller's transaction, so a failed later step leaves no orphan file.
 */
export async function storeUpload(tx: Tx, userId: string, upload: unknown, want: "photo" | "audio"): Promise<StoredFile> {
  if (!(upload instanceof File) || upload.size === 0) return { error: "Choose a file", status: 400 };
  const max = want === "photo" ? MAX_PHOTO_BYTES : MAX_AUDIO_BYTES;
  if (upload.size > max) return { error: `That file is too big (limit ${Math.round(max / 1e6)} MB)`, status: 413 };
  const data = Buffer.from(await upload.arrayBuffer());
  const kind = sniffFile(data);
  if (!kind || kind.kind !== want) return { error: want === "photo" ? "That isn't a JPEG, PNG or WebP image" : "That isn't a supported audio file", status: 415 };
  return { id: await storeBytes(tx, userId, data, kind) };
}

/** Store bytes whose type `sniffFile` has already worked out. */
export async function storeBytes(tx: Tx, userId: string, data: Buffer, { kind, mime }: NonNullable<ReturnType<typeof sniffFile>>): Promise<string> {
  const [row] = await tx.insert(files).values({ userId, kind, mime, sizeBytes: data.length }).returning({ id: files.id });
  await tx.insert(fileBlobs).values({ fileId: row.id, data });
  return row.id;
}
