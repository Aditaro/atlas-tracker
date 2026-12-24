/**
 * Full, verified backup. Writes one folder under backups/ containing:
 *   db.dump        compressed Postgres dump (pg_dump -Fc)
 *   files/         copy of the uploads folder, when one exists
 *   manifest.json  checksum, size and exact per-table row counts
 * then proves the dump is readable. A backup that was never checked is a hope.
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

import { dbExec, pgDatabase, psql, tableCounts } from "./lib/pg-docker.mjs";

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const directory = join(process.env.BACKUP_DIR || "backups", `atlas-${stamp}`);
const uploads = process.env.UPLOADS_DIR || "uploads";
const dump = join(directory, "db.dump");

await mkdir(directory, { recursive: true, mode: 0o700 });
try {
  const out = createWriteStream(dump, { mode: 0o600 });
  // Attach the finish listener before the dump runs, or the event is missed.
  const written = new Promise((resolve, reject) => out.once("finish", resolve).once("error", reject));
  await dbExec(["pg_dump", "-U", process.env.POSTGRES_USER || "atlas", "-Fc", pgDatabase], { stdout: out });
  await written;

  // Proof it is readable: the archive table of contents must list entries.
  const toc = await dbExec(["pg_restore", "--list"], { stdin: createReadStream(dump) });
  const entries = toc.split("\n").filter((line) => line && !line.startsWith(";")).length;
  if (entries === 0) throw new Error("Dump is unreadable: archive listed no entries");

  const hash = createHash("sha256");
  await pipeline(createReadStream(dump), hash);

  let fileCopied = false;
  if (existsSync(uploads)) {
    await cp(uploads, join(directory, "files"), { recursive: true });
    fileCopied = true;
  }

  const manifest = {
    format: 1,
    createdAt: new Date().toISOString(),
    database: pgDatabase,
    migrations: Number(await psql(pgDatabase, "select count(*) from drizzle.__drizzle_migrations")),
    dump: { file: "db.dump", sha256: hash.digest("hex"), bytes: (await stat(dump)).size, entries },
    filesIncluded: fileCopied,
    tables: await tableCounts(pgDatabase),
  };
  await writeFile(join(directory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });

  const rows = Object.values(manifest.tables).reduce((a, b) => a + b, 0);
  console.log(`Backup verified: ${directory}`);
  console.log(`  ${Object.keys(manifest.tables).length} tables, ${rows} rows, ${manifest.dump.bytes} bytes, sha256 ${manifest.dump.sha256.slice(0, 12)}…`);
  console.log("Copy this whole folder to encrypted storage, and test it with: npm run db:restore -- <folder>");
} catch (error) {
  await rm(directory, { recursive: true, force: true });
  console.error(`Backup failed, partial folder removed: ${error.message}`);
  process.exitCode = 1;
}
