/**
 * Build a clean, self-contained copy of the server for a device: `node scripts/bundle.mjs <dir>`.
 * Run `npm run build` first. The PGlite integration run tests exactly this output.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import picomatch from "next/dist/compiled/picomatch/index.js";

/**
 * How often each of Next's files asks for something next.config.ts leaves out. All were read for Next 16.5.3: they run only
 * for `next dev`, a next.config.ts that isn't built yet, the edge runtime, Next's own test mode or image resizing.
 */
const ASKS = {
  "build/next-config-ts/require-hook.js": 1, "build/next-config-ts/transpile-config.js": 1, "lib/verify-typescript-setup.js": 3,
  "server/config.js": 1, "server/image-optimizer/sharp.js": 1, "server/lib/render-server.js": 1, "server/lib/router-server.js": 3,
  "server/lib/start-server.js": 1, "server/next-server.js": 4, "server/next.js": 2, "server/web/adapter.js": 1,
};

/** A Next upgrade must not make the phone need something it doesn't have, so stop here rather than there. */
function checkLeftOut(out) {
  const { config } = JSON.parse(readFileSync(".next/required-server-files.json", "utf8"));
  const leftOut = picomatch(config.outputFileTracingExcludes["next-server"]), next = "node_modules/next/dist";
  for (const entry of readdirSync(join(out, next), { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith(".js"))) {
    const file = relative(join(out, next), join(entry.parentPath, entry.name)), { resolve: find } = createRequire(resolve(next, file));
    let asks = 0;
    for (const [, name] of readFileSync(join(out, next, file), "utf8").matchAll(/\b(?:require|import)\(\s*["']([^"'\n]+)["']\s*\)/g)) {
      try { if (leftOut(relative(".", find(name)))) asks++; } catch { /* not installed at all, so Next can't count on it */ }
    }
    if (asks > (ASKS[file] ?? 0)) throw new Error(`next/dist/${file} asks for something the bundle leaves out (${asks} times). See outputFileTracingExcludes in next.config.ts and ASKS here.`);
  }
  const { functions, middleware } = JSON.parse(readFileSync(".next/server/middleware-manifest.json", "utf8"));
  if (Object.keys({ ...functions, ...middleware }).length) throw new Error("Something here uses the edge runtime, which the bundle leaves out");
}

export function bundle(out) {
  if (!existsSync(".next/standalone/server.js")) throw new Error("Run `npm run build` first");
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
  mkdirSync(out, { recursive: true });
  cpSync(".next/standalone", out, {
    recursive: true,
    filter: (src) => {
      const path = relative(".next/standalone", src);
      // Next copies .env* into standalone. Those are this machine's secrets and must never ship.
      // The .nft.json lists only say which files to copy, and that is done.
      return !path.startsWith(".env") && !path.endsWith(".nft.json");
    },
  });
  checkLeftOut(out);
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
