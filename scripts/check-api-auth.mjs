/**
 * Keep the personal-data API boundary explicit.
 *
 * Atlas is self-hosted, but a forgotten authentication guard is still a data
 * exposure. Public routes are deliberately few and are named here rather than
 * inferred from a route's HTTP method.
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const root = process.cwd();
const apiRoot = join(root, "src/app/api");
const publicRoutes = new Set([
  "auth/login/route.ts",
  "auth/logout/route.ts",
  "auth/verify-2fa/route.ts",
  "health/route.ts",
]);

async function routeFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return entry.isFile() && entry.name === "route.ts" ? [path] : [];
  }));
  return nested.flat();
}

const problems = [];
for (const file of await routeFiles(apiRoot)) {
  const route = relative(apiRoot, file);
  if (publicRoutes.has(route)) continue;

  const source = await readFile(file, "utf8");
  if (!/await\s+getCurrentUser\s*\(\s*\)/.test(source)) {
    problems.push(`${route} does not establish an authenticated user`);
  }
  if (route.includes("[") && !/isUuid\s*\(/.test(source)) {
    problems.push(`${route} does not validate its UUID path parameters`);
  }
}

if (problems.length > 0) {
  console.error("API authentication boundary failed:\n" + problems.join("\n"));
  process.exit(1);
}

console.log("API boundary passed: personal-data routes require a user and dynamic IDs are validated.");
