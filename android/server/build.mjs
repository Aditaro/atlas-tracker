/** Assemble everything the phone app carries: `npm run build && node android/server/build.mjs <empty dir>`. */
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { tsImport } from "tsx/esm/api";
import { bundle } from "../../scripts/bundle.mjs";
import { migrateTo } from "../../scripts/lib/portable.mjs";
import { pack } from "./empty.mjs";

const out = process.argv[2];
if (!out) throw new Error("Usage: node android/server/build.mjs <empty output dir>");
bundle(join(out, "bundle"));
for (const file of ["main.mjs", "empty.mjs"]) cpSync(join("android/server", file), join(out, file));
cpSync("scripts/lib/portable.mjs", join(out, "portable.mjs"));
cpSync("src/db/migrations", join(out, "drizzle"), { recursive: true });
/** Runtime files only: no type definitions, source maps or CommonJS twins. */
for (const [name, from] of [["@electric-sql/pglite", "dist"], ["@electric-sql/pglite-socket", "dist"], ["jose", "dist"]]) {
  const src = join("node_modules", name), dest = join(out, "node_modules", name);
  mkdirSync(dest, { recursive: true });
  cpSync(join(src, "package.json"), join(dest, "package.json"));
  cpSync(join(src, from), join(dest, from), { recursive: true, filter: (f) => !/\.(map|cjs|d\.ts|d\.cts|tar\.gz)$/.test(f) && !/\/(contrib|types)(\/|$)/.test(f) });
}

/** An empty database with every migration applied and no one in it, made exactly as the phone would make it. */
const made = mkdtempSync(join(tmpdir(), "atlas-empty-"));
try {
  const pg = await PGlite.create(join(made, "db"));
  await migrateTo(async (text, params) => (params ? (await pg.query(text, params)).rows : ((await pg.exec(text)).at(-1)?.rows ?? [])), "src/db/migrations");
  await pg.close(); // a clean stop, so the phone has nothing to recover
  pack(join(made, "db"), join(out, "empty.db"));
} finally { rmSync(made, { recursive: true, force: true }); }

/** Short quotes for the opening screen, one "words<tab>source" a line. build.sh puts them where Android can read them before anything is unpacked. */
const { LINES } = await tsImport("../../src/lib/lines.ts", import.meta.url);
const quotes = [...LINES.open, ...LINES.going, ...LINES.back].filter((line) => line.from && line.text.length <= 90);
if (!quotes.length) throw new Error("No quotes for the opening screen");
writeFileSync(join(out, "quotes.txt"), quotes.map((line) => `${line.text}\t${line.from}\n`).join(""));

if (process.env.PERSONAL) writeFileSync(join(out, "personal"), ""); // your own copy, never shared: AniList is on
console.log(`Phone files in ${out}:`, readdirSync(out).join(", "));
