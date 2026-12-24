/**
 * Restore a backup folder and prove it matches its manifest.
 *
 *   npm run db:restore -- backups/atlas-<stamp>
 *       Restores into a NEW scratch database, compares every table's row
 *       count to the manifest, then drops it (add --keep to inspect it).
 *       Touches nothing that exists. This is the drill.
 *
 *   npm run db:restore -- backups/atlas-<stamp> --replace-live-data
 *       Restores over the configured database (drops existing objects first).
 *       Take a fresh backup first; this is irreversible.
 */
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

import { dbExec, pgDatabase, pgUser, psql, tableCounts } from "./lib/pg-docker.mjs";

const [folder, ...flags] = process.argv.slice(2);
if (!folder) {
  console.error("Usage: npm run db:restore -- <backup folder> [--replace-live-data]");
  process.exit(2);
}
const replaceLive = flags.includes("--replace-live-data");

const manifest = JSON.parse(await readFile(join(folder, "manifest.json"), "utf8"));
const dump = join(folder, manifest.dump.file);

const hash = createHash("sha256");
await pipeline(createReadStream(dump), hash);
if (hash.digest("hex") !== manifest.dump.sha256) {
  console.error("Checksum mismatch: this backup is corrupt or was modified. Not restoring.");
  process.exit(1);
}

const target = replaceLive ? pgDatabase : `atlas_restore_${Date.now()}`;
try {
  if (!replaceLive) {
    await psql("postgres", `create database "${target}"`);
  }
  await dbExec(
    ["pg_restore", "-U", pgUser, "-d", target, "--no-owner", ...(replaceLive ? ["--clean", "--if-exists"] : [])],
    { stdin: createReadStream(dump) },
  );

  const restored = await tableCounts(target);
  const problems = [];
  for (const [table, expected] of Object.entries(manifest.tables)) {
    if (restored[table] !== expected) problems.push(`${table}: expected ${expected}, got ${restored[table] ?? "missing"}`);
  }
  if (problems.length) {
    console.error(`Restore did NOT match the manifest:\n  ${problems.join("\n  ")}`);
    process.exitCode = 1;
  } else {
    const rows = Object.values(restored).reduce((a, b) => a + b, 0);
    console.log(`Restore verified: ${Object.keys(restored).length} tables, ${rows} rows, all counts match.`);
  }
} catch (error) {
  console.error(`Restore failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  // The drill leaves nothing behind unless asked to keep it for inspection.
  if (!replaceLive) {
    if (flags.includes("--keep")) console.log(`Scratch database "${target}" kept.`);
    else await psql("postgres", `drop database if exists "${target}"`).catch(() => {});
  }
}
