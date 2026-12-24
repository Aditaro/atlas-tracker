import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { appLog } from "@/db/schema";
import { formatLogMessage } from "./app-log-format";

/** Best-effort local diagnostics; logging must never break the operation being logged. */
export async function logError(
  area: string,
  error: unknown,
  userId?: string | null,
  digest?: string,
): Promise<void> {
  try {
    await db.insert(appLog).values({
      userId: userId ?? null,
      area: area.slice(0, 80),
      message: formatLogMessage(error),
      digest,
    });
    await db.execute(sql`
      DELETE FROM app_log
      WHERE created_at < now() - interval '30 days'
         OR id IN (
           SELECT id FROM app_log
           ORDER BY created_at DESC
           OFFSET 500
         )
    `);
  } catch (failure) {
    try {
      console.error("[app-log] failed", formatLogMessage(failure));
    } catch {
      // Even a console failure must not reach the caller.
    }
  }
}
