/**
 * The version in package.json is always the one that comes next, worked out from the changelog:
 * a "### Breaking" section means a new major version (a new minor one before 1.0.0), "### New" a new
 * minor one, and anything else a patch. With nothing under "Unreleased", it is the version already out.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** What the version should be, given the changelog. */
export function nextVersion(changelog) {
  const [, unreleased = "", rest = ""] = changelog.match(/^## Unreleased\n([\s\S]*?)(?=^## )([\s\S]*)/m) ?? [];
  const last = rest.match(/^## (\d+)\.(\d+)\.(\d+) \(\d{4}-\d{2}-\d{2}\)$/m);
  if (!last) throw new Error('The changelog needs "## Unreleased", then the last version as "## 1.2.3 (2026-01-31)"');
  const [major, minor, patch] = last.slice(1).map(Number);
  if (!unreleased.trim()) return `${major}.${minor}.${patch}`;
  if (/^### Breaking$/m.test(unreleased)) return major ? `${major + 1}.0.0` : `0.${minor + 1}.0`;
  return /^### New$/m.test(unreleased) ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version } = JSON.parse(readFileSync("package.json", "utf8")), lock = JSON.parse(readFileSync("package-lock.json", "utf8")).version;
  const expected = nextVersion(readFileSync("docs/CHANGELOG.md", "utf8"));
  if (version !== expected || lock !== expected) {
    console.error(`The changelog says the version is ${expected}, but package.json says ${version} and package-lock.json ${lock}.\nRun: npm version ${expected} --no-git-tag-version`);
    process.exit(1);
  }
  console.log(`Version ${version} matches what the changelog says has changed.`);
}
