/** Assemble everything the phone app carries: `npm run build && node android/server/build.mjs <empty dir>`. */
import { cpSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bundle } from "../../scripts/bundle.mjs";

const out = process.argv[2];
if (!out) throw new Error("Usage: node android/server/build.mjs <empty output dir>");
bundle(join(out, "bundle"));
cpSync("android/server/main.mjs", join(out, "main.mjs"));
cpSync("scripts/lib/portable.mjs", join(out, "portable.mjs"));
cpSync("src/db/migrations", join(out, "drizzle"), { recursive: true });
/** Runtime files only: no type definitions, source maps or CommonJS twins. */
for (const [name, from] of [["@electric-sql/pglite", "dist"], ["@electric-sql/pglite-socket", "dist"], ["jose", "dist"]]) {
  const src = join("node_modules", name), dest = join(out, "node_modules", name);
  mkdirSync(dest, { recursive: true });
  cpSync(join(src, "package.json"), join(dest, "package.json"));
  cpSync(join(src, from), join(dest, from), { recursive: true, filter: (f) => !/\.(map|cjs|d\.ts|d\.cts|tar\.gz)$/.test(f) && !/\/(contrib|types)(\/|$)/.test(f) });
}
if (process.env.PERSONAL) writeFileSync(join(out, "personal"), ""); // your own copy, never shared: AniList is on
console.log(`Phone files in ${out}:`, readdirSync(out).join(", "));
