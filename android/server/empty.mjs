/**
 * The empty database Atlas carries. Making one takes seconds, unpacking this one is quick.
 * The file is a sha256, then brotli of: the length of a list, the list ([path] is a folder, [path, bytes] a file), every file's contents.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { open, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";

const sha256 = (data) => createHash("sha256").update(data).digest();

export function pack(dir, file) {
  const list = [], contents = [];
  // Postgres keeps three nearly identical databases: the same file of each goes side by side, where the packer sees it is the same.
  const entries = readdirSync(dir, { recursive: true, withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name === b.name ? 0 : 1));
  for (const entry of entries) {
    const path = join(entry.parentPath, entry.name), name = relative(dir, path);
    if (entry.isDirectory()) { list.push([name]); continue; }
    const data = readFileSync(path);
    list.push([name, data.length]);
    contents.push(data);
  }
  const names = Buffer.from(JSON.stringify(list)), length = Buffer.alloc(4);
  length.writeUInt32LE(names.length);
  const packed = brotliCompressSync(Buffer.concat([length, names, ...contents]), { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 24 } });
  writeFileSync(file, Buffer.concat([sha256(packed), packed]));
}

/** Unpack into `dir`, replacing what is there. Everything is on storage before this returns, so the folder can be renamed into place. */
export async function unpack(file, dir) {
  const raw = readFileSync(file), packed = raw.subarray(32);
  if (!sha256(packed).equals(raw.subarray(0, 32))) throw new Error("The ready-made database is damaged");
  const data = brotliDecompressSync(packed);
  let at = 4 + data.readUInt32LE(0);
  const list = JSON.parse(data.subarray(4, at).toString("utf8"));
  rmSync(dir, { recursive: true, force: true });
  const folders = [dir, ...list.filter((item) => item.length === 1).map(([name]) => join(dir, name))];
  for (const folder of folders) mkdirSync(folder, { recursive: true, mode: 0o700 });
  const files = list.filter((item) => item.length === 2).map(([name, bytes]) => [join(dir, name), data.subarray(at, (at += bytes))]).values();
  // Several at a time: waiting for storage is most of the work.
  await Promise.all(Array.from({ length: 16 }, async () => { for (const [path, bytes] of files) await writeFile(path, bytes, { mode: 0o600, flush: true }); }));
  for (const folder of folders) { const handle = await open(folder, "r"); try { await handle.sync(); } finally { await handle.close(); } }
}
