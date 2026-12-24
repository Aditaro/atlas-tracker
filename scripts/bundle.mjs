/**
 * Build a clean, self-contained copy of the server for a device: `node scripts/bundle.mjs <dir>`.
 * Run `npm run build` first. The PGlite integration run tests exactly this output.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

/** Next traces these in, but nothing uses them at runtime: image resizing (PC binaries) and build-time compilers. */
const UNUSED = [
  "node_modules/@img", "node_modules/sharp", "node_modules/caniuse-lite",
  ...["babel", "babel-packages", "postcss-preset-env", "cssnano-simple", "crypto-browserify"].map((n) => `node_modules/next/dist/compiled/${n}`),
];

export function bundle(out) {
  if (!existsSync(".next/standalone/server.js")) throw new Error("Run `npm run build` first");
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
  mkdirSync(out, { recursive: true });
  cpSync(".next/standalone", out, {
    recursive: true,
    filter: (src) => {
      const path = relative(".next/standalone", src);
      // Next copies .env* into standalone. Those are this machine's secrets and must never ship.
      return !path.startsWith(".env") && !UNUSED.includes(path);
    },
  });
  cpSync(".next/static", join(out, ".next/static"), { recursive: true });
  cpSync("public", join(out, "public"), { recursive: true });
  // Next writes the folder it was built in all over its output, and that names the person who built it.
  const here = [process.cwd(), encodeURIComponent(process.cwd())];
  for (const entry of readdirSync(out, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name), data = readFileSync(path);
    if (here.some((h) => data.includes(h))) writeFileSync(path, here.reduce((text, h) => text.replaceAll(h, "/atlas"), data.toString("utf8")));
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (!process.argv[2]) throw new Error("Usage: node scripts/bundle.mjs <empty output dir>");
  console.log(`Bundled to ${bundle(process.argv[2])}`);
}
