import { desc, eq, isNull, or } from "drizzle-orm";
import { ArrowLeft, Bug } from "lucide-react";
import Link from "next/link";

import { ClearLogButton } from "@/components/settings/clear-log-button";
import { Card, CardHeader } from "@/components/ui/card";
import { db } from "@/db";
import { appLog } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Diagnostics" };

export default async function DiagnosticsPage() {
  const user = await requireUser();
  const rows = await db
    .select({
      id: appLog.id,
      area: appLog.area,
      message: appLog.message,
      digest: appLog.digest,
      createdAt: appLog.createdAt,
    })
    .from(appLog)
    .where(or(eq(appLog.userId, user.id), isNull(appLog.userId)))
    .orderBy(desc(appLog.createdAt))
    .limit(50);
  const formatter = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: user.timezone,
  });

  return (
    <div>
      <header className="pt-2 pb-1">
        <Link
          href="/settings"
          className="mb-2 inline-flex items-center gap-1 text-sm text-text-muted hover:text-text"
        >
          <ArrowLeft className="size-4" />
          Settings
        </Link>
        <div className="flex items-center gap-2">
          <Bug className="size-5 text-text-secondary" aria-hidden />
          <h1 className="font-display text-3xl font-bold">Diagnostics</h1>
        </div>
      </header>
      <Card className="mt-4">
        <CardHeader title="Recent errors" action={<ClearLogButton />} />
        <p className="mb-3 text-xs text-text-muted">
          Stored only in this Atlas database. Entries expire after 30 days.
        </p>
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-text-muted">No errors have been logged.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium">{row.area}</p>
                  <time dateTime={row.createdAt.toISOString()} className="text-xs text-text-muted">
                    {formatter.format(row.createdAt)}
                  </time>
                </div>
                <p className="mt-1 text-sm break-words whitespace-pre-wrap text-text-secondary">
                  {row.message}
                </p>
                {row.digest ? (
                  <p className="mt-1 font-mono text-xs break-all text-text-muted">
                    Reference: {row.digest}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
