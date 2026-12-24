/**
 * Thin helpers for talking to the Compose `db` service. Shared by backup and
 * restore so both go through the same code path.
 */
import { spawn } from "node:child_process";

export const pgUser = process.env.POSTGRES_USER || "atlas";
export const pgDatabase = process.env.POSTGRES_DB || "atlas";

/** Run `docker compose exec db <args>`; resolves with stdout, rejects on non-zero exit. */
export function dbExec(args, { stdin = null, stdout = null } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", ["compose", "exec", "-T", "db", ...args], {
      stdio: [stdin ? "pipe" : "ignore", stdout ? "pipe" : "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stderr.on("data", (chunk) => (err += chunk));
    if (stdout) child.stdout.pipe(stdout);
    else child.stdout.on("data", (chunk) => (out += chunk));
    if (stdin) stdin.pipe(child.stdin);
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${args[0]} exited ${code}: ${err.trim()}`)),
    );
  });
}

export const psql = (database, sql) =>
  dbExec(["psql", "-U", pgUser, "-d", database, "-At", "-v", "ON_ERROR_STOP=1", "-c", sql]);

/** Exact row count for every public base table: { table: count }. */
export async function tableCounts(database) {
  const names = (
    await psql(
      database,
      "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1",
    )
  )
    .split("\n")
    .filter(Boolean);
  const counts = {};
  for (const name of names) {
    // Names come from information_schema, never from user input.
    counts[name] = Number(await psql(database, `select count(*) from "${name}"`));
  }
  return counts;
}
