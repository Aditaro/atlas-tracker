/** Assemble everything the phone app carries: `npm run build && node android/server/build.mjs <empty dir>`. */
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
/** For a browser, and never asked for here: main.mjs answers for sw.js itself, Android's web view is too new for the polyfills, Atlas has no old-style pages, and routes under /api have no screen. */
const web = join(out, "bundle/.next/static/chunks");
for (const file of readdirSync(web).filter((f) => /^(polyfills|framework|main)-(?!app-)/.test(f))) rmSync(join(web, file));
rmSync(join(web, "app/api"), { recursive: true });
rmSync(join(out, "bundle/public/sw.js"));

for (const file of ["main.mjs", "empty.mjs"]) cpSync(join("android/server", file), join(out, file));
cpSync("scripts/lib/portable.mjs", join(out, "portable.mjs"));
cpSync("src/db/migrations", join(out, "drizzle"), { recursive: true });
/** Runtime files only: no type definitions, source maps, CommonJS twins or separate entry points. */
for (const name of ["@electric-sql/pglite", "@electric-sql/pglite-socket"]) {
  const src = join("node_modules", name), dest = join(out, "node_modules", name);
  mkdirSync(dest, { recursive: true });
  cpSync(join(src, "package.json"), join(dest, "package.json"));
  cpSync(join(src, "dist"), join(dest, "dist"), { recursive: true, filter: (f) => !/\.(map|cjs|d\.ts|d\.cts|tar\.gz)$/.test(f) && !/\/(contrib|types|live|worker|node-postgres|scripts)(\/|$)/.test(f) && !/\/(pglite|initdb|templating)\.js$/.test(f) });
}

/**
 * PGlite keeps PostgreSQL's own files in one, pglite.data, with a list of what is where in its code. All of it is read
 * at every start. Out go the text encodings other than UTF-8, replication, and the tools for building extensions.
 */
{
  const dist = join(out, "node_modules/@electric-sql/pglite/dist"), data = readFileSync(join(dist, "pglite.data"));
  const code = readdirSync(dist).filter((f) => f.endsWith(".js")).map((f) => join(dist, f)).find((f) => readFileSync(f, "utf8").includes("remote_package_size:"));
  const text = readFileSync(code, "utf8"), list = /files:\[((?:\{filename:"[^"]+",start:[\de]+,end:[\de]+\},?)+)\],remote_package_size:([\de]+)/.exec(text);
  const files = [...(list?.[1] ?? "").matchAll(/filename:"([^"]+)",start:([\de]+),end:([\de]+)/g)].map(([, name, start, end]) => ({ name, bytes: data.subarray(Number(start), Number(end)) }));
  const kept = files.filter((f) => !/\/lib\/postgresql\/(pgxs\/.+|\w+_and_\w+\.so|euc2004_sjis2004\.so|cyrillic\.so|libpqwalreceiver\.so|pgoutput\.so)$/.test(f.name));
  if (files.reduce((n, f) => n + f.bytes.length, 0) !== data.length || Number(list[2]) !== data.length || kept.length === files.length) throw new Error("PGlite packs its files differently now: look at this step again");
  let at = 0;
  const listed = kept.map((f) => `{filename:"${f.name}",start:${at},end:${(at += f.bytes.length)}}`).join(",");
  writeFileSync(join(dist, "pglite.data"), Buffer.concat(kept.map((f) => f.bytes)));
  writeFileSync(code, text.replace(list[0], () => `files:[${listed}],remote_package_size:${at}`));
}

/** An empty database with every migration applied and no one in it, made exactly as the phone would make it. */
const made = mkdtempSync(join(tmpdir(), "atlas-empty-"));
try {
  const pg = await PGlite.create(join(made, "db"));
  await migrateTo(async (text, params) => (params ? (await pg.query(text, params)).rows : ((await pg.exec(text)).at(-1)?.rows ?? [])), "src/db/migrations");
  // Start a new log, so the 16 MB one that lists every step of making this isn't carried along.
  for (const step of ["set wal_recycle = off", "select pg_switch_wal()", "checkpoint"]) await pg.exec(step);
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
