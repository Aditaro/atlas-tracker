import "server-only";

import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { formatBytes } from "@/lib/format-bytes";
import { version } from "../../../package.json";

export { version };

/**
 * What a bug report needs to know. Nothing here says who you are or what you wrote.
 * The phone's app says which Android it is: a browser always answers 10, for privacy.
 */
export async function getAbout(agent: string): Promise<[label: string, value: string][]> {
  const [row] = await db.execute<{ postgres: string; bytes: string; changes: number }>(sql`
    select current_setting('server_version') as postgres, pg_database_size(current_database())::text as bytes,
      (select count(*)::int from drizzle.__drizzle_migrations) as changes`);
  const browser = (/(?:Chrome|Firefox)\/(\d+)/.exec(agent) ?? /Version\/(\d+)/.exec(agent))?.[1];
  return [
    ["Version", version],
    ["Running on", process.env.ATLAS_DEVICE === "phone" ? `Android ${process.env.ATLAS_ANDROID ?? "phone"}` : "Computer"],
    ...(browser ? [["Browser engine", browser] as [string, string]] : []),
    ["Node", process.versions.node],
    ["Database", `Postgres ${row.postgres}, ${formatBytes(Number(row.bytes))}, step ${row.changes}`],
  ];
}

/** The last things the phone's own server printed, newest first. A computer keeps these with Docker instead. */
export async function getStartLog(): Promise<string[]> {
  if (!process.env.ATLAS_LOG) return [];
  const text = await readFile(process.env.ATLAS_LOG, "utf8").catch(() => "");
  return text.split("\n").filter(Boolean).slice(-80).reverse();
}
