/**
 * Enforces the two architecture boundaries that make Atlas both modular and
 * ready for a future device-local mirror:
 *
 * - Query modules are server-only and own database reads.
 * - Core calculations remain browser-portable, with no DB/ORM/Node imports.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const queryDirectory = join(root, "src/lib/queries");
const portableDirectories = [
  join(root, "src/lib/fitness"),
  join(root, "src/lib/stats"),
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
  "src/lib/finance/transfer.ts",
  "src/lib/spine.ts",
  "src/lib/study-shared.ts",
  "src/lib/calendar/shared.ts",
  "src/lib/challenges-shared.ts",
  "src/lib/decisions-shared.ts",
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
    return entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts") ? [path] : [];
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
for (const file of portable) {
  const source = await readFile(file, "utf8");
  for (const rule of forbidden) {
    if (rule.pattern.test(source)) problems.push(`${relative(file)} imports ${rule.label} but must stay browser-portable.`);
  }
}

if (problems.length > 0) {
  console.error("Architecture boundary check failed:");
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}

console.log(`Architecture boundaries passed: ${queryFiles.length} server queries and ${portable.length} browser-portable calculation modules.`);

function relative(file) {
  return file.slice(root.length + 1);
}
