/**
 * Enforces the architecture boundaries that make Atlas both modular and
 * ready for a future device-local mirror:
 *
 * - Query modules are server-only and own database reads.
 * - Core calculations remain browser-portable, with no DB/ORM/Node imports.
 * - Screens (.tsx) only show things: no database, no requests. State hooks
 *   (use-*.ts) hold what changes, and reach the server through one client.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const queryDirectory = join(root, "src/lib/queries");
const portableDirectories = [
  join(root, "src/lib/fitness"),
  join(root, "src/lib/stats"),
  join(root, "src/lib/finance"),
];
const portableFiles = [
  "src/lib/dates.ts",
  "src/lib/streaks.ts",
  "src/lib/xp.ts",
  "src/lib/goals.ts",
  "src/lib/challenges.ts",
  "src/lib/csv.ts",
  "src/lib/money.ts",
  "src/lib/recurrence.ts",
  "src/lib/ids.ts",
  "src/lib/format-bytes.ts",
  "src/lib/spine.ts",
  "src/lib/study-shared.ts",
  "src/lib/calendar/shared.ts",
  "src/lib/challenges-shared.ts",
  "src/lib/goals-shared.ts",
  "src/lib/habits-shared.ts",
  "src/lib/nutrition/shared.ts",
  "src/lib/offline-outbox.ts",
  "src/lib/settings-shared.ts",
  "src/lib/tasks/shared.ts",
  "src/lib/study-timer.ts",
].map((file) => join(root, file));

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  }));
  return nested.flat();
}

const problems = [];
const queryFiles = await sourceFiles(queryDirectory);
for (const file of queryFiles) {
  const source = await readFile(file, "utf8");
  if (!/import\s+["']server-only["']/.test(source)) {
    problems.push(`${relative(file)} must import server-only.`);
  }
}

const portable = [
  ...portableFiles,
  ...(await Promise.all(portableDirectories.map(sourceFiles))).flat(),
];
const forbidden = [
  { pattern: /from\s+["']@\/db(?:["']|\/)/, label: "the database" },
  { pattern: /from\s+["']drizzle-orm(?:["']|\/)/, label: "Drizzle" },
  { pattern: /import\s+["']server-only["']/, label: "server-only" },
  { pattern: /from\s+["']node:/, label: "a Node built-in" },
];
for (const file of (await sourceFiles(join(root, "src/lib"))).concat(await sourceFiles(join(root, "src/db")))) {
  if (/from\s+["']@\/(?:components|app)\//.test(await readFile(file, "utf8"))) problems.push(`${relative(file)} imports from a screen. Data never depends on what shows it: move the shared part into src/lib.`);
}
for (const file of portable) {
  const source = await readFile(file, "utf8");
  for (const rule of forbidden) {
    if (rule.pattern.test(source)) problems.push(`${relative(file)} imports ${rule.label} but must stay browser-portable.`);
  }
}

/** What a file imports, and whether only its types are used. */
function importsOf(source) {
  const named = [...source.matchAll(/^\s*(?:import|export)\s+(type\s+)?([\w$*{},\s]+?)\s*from\s*["']([^"']+)["']/gm)]
    .map(([, type, names, from]) => ({ from, typeOnly: Boolean(type) || (names.startsWith("{") && names.replace(/[{}]/g, "").split(",").map((name) => name.trim()).filter(Boolean).every((name) => name.startsWith("type "))) }));
  const whole = [...source.matchAll(/\bimport\s*\(?\s*["']([^"']+)["']/g)].map(([, from]) => ({ from, typeOnly: false }));
  return [...named, ...whole];
}

// A bare fetch( or one on the global object; not prefetch(, refetch( or client.fetch(.
const callsFetch = /(?<![\w$.])(?:(?:window|globalThis|self)\.)?fetch\s*\(/;
const mayFetch = new Set([
  "src/lib/api-client.ts",
  "src/lib/offline-outbox-client.ts",
  "src/lib/app-log-client.ts",
  "src/lib/anilist.ts", // the one outside service, called by the server
]);
const componentFiles = await sourceFiles(join(root, "src/components"));
const appFiles = (await sourceFiles(join(root, "src/app"))).filter((file) => !file.endsWith("/route.ts"));
const screens = [...componentFiles, ...appFiles.filter((file) => file.endsWith(".tsx"))];
for (const file of [...screens, ...appFiles.filter((file) => file.endsWith(".ts")), ...await sourceFiles(join(root, "src/lib"))]) {
  if (!mayFetch.has(relative(file)) && callsFetch.test(await readFile(file, "utf8"))) {
    problems.push(`${relative(file)} calls fetch(; put the request in a use-*.ts hook that uses src/lib/api-client.ts.`);
  }
}
for (const file of screens) {
  const source = await readFile(file, "utf8");
  const imports = importsOf(source);
  if (imports.some(({ from, typeOnly }) => /^(?:@\/db|drizzle-orm)(?:\/|$)/.test(from) && !(typeOnly && /^@\/db\/schema(?:\/|$)/.test(from)))) {
    problems.push(`${relative(file)} imports the database; read it through src/lib/queries.`);
  }
  if (!file.endsWith(".tsx")) continue;
  if (imports.some(({ from, typeOnly }) => from === "@/lib/api-client" && !typeOnly)) {
    problems.push(`${relative(file)} imports the API client; call it from a use-*.ts hook.`);
  }
  if (/\buse(?:Mutation|Query)\b/.test(source)) {
    problems.push(`${relative(file)} uses useQuery or useMutation; move it to a use-*.ts hook.`);
  }
}

if (problems.length > 0) {
  console.error("Architecture boundary check failed:");
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}

console.log(`Architecture boundaries passed: ${queryFiles.length} server queries, ${portable.length} browser-portable calculation modules and ${screens.length} screen files.`);

function relative(file) {
  return file.slice(root.length + 1);
}
