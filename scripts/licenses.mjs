/** Write public/licenses.txt: the notices of everything Atlas ships. `node scripts/licenses.mjs`.
 * `licenses-bundled.txt` holds what npm can't list: code packed inside other packages (PostgreSQL in PGlite, libraries
 * in Next.js), Node.js itself, and the Android and Kotlin libraries. Check it when any of those is upgraded. */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dirs = execFileSync("npm", ["ls", "--omit=dev", "--all", "--parseable"], { encoding: "utf8", maxBuffer: 1 << 26 }).split("\n").slice(1).filter(Boolean);
const seen = new Map(), bare = [];
/** Installed here, but scripts/bundle.mjs leaves them out of what ships. */
const notShipped = /^(sharp|@img\/.*|@next\/(swc|safe-image-optimization)-.*|caniuse-lite)$/;
for (const dir of new Set(dirs)) {
  if (!existsSync(join(dir, "package.json"))) continue;
  const { name, version, license } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  if (notShipped.test(name)) continue;
  const files = readdirSync(dir).filter((f) => /^(licen[cs]e|notice|copying)/i.test(f) && !/\.(js|ts)$/.test(f));
  if (!files.length) { bare.push(`${name} ${version}: ${license ?? "see its page on npm"}`); continue; }
  const text = files.map((f) => readFileSync(join(dir, f), "utf8").trim()).join("\n\n");
  seen.set(text, [...(seen.get(text) ?? []), `${name} ${version}`]);
}
const line = "=".repeat(78);
const parts = [readFileSync("docs/NOTICE.md", "utf8").trim(), readFileSync("scripts/licenses-bundled.txt", "utf8").trim(), ...[...seen].map(([text, names]) => `${names.sort().join(", ")}\n\n${text}`), `Packages that name a licence but include no text:\n\n${bare.sort().join("\n")}`];
writeFileSync("public/licenses.txt", `${parts.join(`\n\n${line}\n\n`)}\n`);
console.log(`${seen.size} licence texts, ${bare.length} without one`);
