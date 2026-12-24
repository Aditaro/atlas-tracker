/**
 * Write this laptop's Atlas as one file the phone app can restore:
 *   npm run backup:phone -- [output folder]
 * It holds everything, including journals and photos, and is not encrypted. Keep it private.
 */
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import postgres from "postgres";
import { writeBackup } from "./lib/portable.mjs";

const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try {
  const dir = resolve(process.argv[2] ?? "backups");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `atlas-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.atlas`);
  const done = await writeBackup(async (text, params = []) => [...await sql.unsafe(text, params)], file, { device: "laptop" });
  console.log(`${file}\n${Object.values(done.tables).reduce((a, t) => a + t.rows, 0)} records, verified on restore.`);
} finally { await sql.end(); }
