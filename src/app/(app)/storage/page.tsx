import Link from "next/link";
import { Search } from "lucide-react";

import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { LENSES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { getUserPreferences } from "@/lib/queries/settings";
import { getStorageCounts, getStored } from "@/lib/queries/storage";
import { userToday } from "@/lib/queries/today";
import { STORAGE_KINDS, type StorageKind } from "@/lib/storage";

export const metadata = { title: "Storage" };

const storageModule = LENSES.find((lens) => lens.key === "storage")!;

export default async function StoragePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const params = await searchParams;
  const asked = typeof params.kind === "string" ? params.kind : "";
  const kind: StorageKind = Object.hasOwn(STORAGE_KINDS, asked) ? asked as StorageKind : "tasks";
  const query = typeof params.q === "string" ? params.q : "";
  const askedShow = typeof params.show === "string" && /^\d+$/.test(params.show) ? Number(params.show) : 50;
  const show = Math.min(5_000, Math.max(50, askedShow));
  const [preferences, counts, found] = await Promise.all([
    getUserPreferences(user.id),
    getStorageCounts(user.id, user.timezone, today),
    getStored(user.id, user.timezone, today, kind, { q: query, limit: show + 1 }),
  ]);
  const rows = found.slice(0, show);

  const href = (nextKind: StorageKind, nextShow?: number) => {
    const next = new URLSearchParams({ kind: nextKind });
    if (query) next.set("q", query);
    if (nextShow) next.set("show", String(nextShow));
    return `/storage?${next}`;
  };
  const more = found.length > show && show < 5_000 ? href(kind, show + 50) : null;
  const empty = query
    ? "Nothing matches that search."
    : preferences.storageDays === 0
      ? "Nothing in storage yet. Finished things stay on their everyday screens."
      : `Nothing in storage yet. Finished things move here after ${preferences.storageDays} days.`;

  return (
    <div>
      <ModuleHeader module={storageModule} back={{ href: "/more", label: "Review" }} />
      <p className="mt-1 text-sm text-text-secondary">
        Nothing is deleted, and it all still counts. <Link href="/settings" className="inline-flex min-h-11 items-center text-accent hover:underline">Change the number of days.</Link>
      </p>

      <nav aria-label="Storage kinds" className="mt-3 flex flex-wrap gap-2">
        {(Object.keys(STORAGE_KINDS) as StorageKind[]).map((key) => (
          <Link key={key} href={href(key)} aria-current={kind === key ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm ${kind === key ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`}>
            {STORAGE_KINDS[key]} <span data-numeric className="ml-1.5 text-xs text-text-muted">{counts[key]}</span>
          </Link>
        ))}
      </nav>

      <form className="mt-3 flex gap-2" role="search">
        <input type="hidden" name="kind" value={kind} />
        <label className="sr-only" htmlFor="storage-search">Search storage</label>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-3 left-3 size-4 text-text-muted" />
          <input id="storage-search" name="q" defaultValue={query} placeholder="Search storage" className="h-11 w-full rounded-lg border border-border bg-surface-2 pr-3 pl-9 text-sm outline-none focus:border-accent" />
        </div>
        <button className={buttonVariants({ size: "md" })}>Search</button>
      </form>

      <Card className="mt-4">
        <CardHeader title={STORAGE_KINDS[kind]} action={<span data-numeric className="text-xs text-text-muted">{counts[kind]}</span>} />
        {rows.length === 0 ? <EmptyState message={empty} /> : (
          <ul className="divide-y divide-border">
            {rows.map((row) => {
              const rowHref = kind === "tasks" || kind === "habits" ? `/${kind}/${row.id}` : `/${kind}?stored=1`;
              return (
                <li key={row.id}>
                  <Link href={rowHref} className="-mx-1 flex min-h-11 items-center gap-3 rounded-lg px-1 py-2 text-sm hover:bg-surface-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{row.title}</span>
                      <span className="block text-xs text-text-muted">{row.detail} · <time dateTime={row.finishedOn}>{shortDate(row.finishedOn, { relativeTo: today })}</time></span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {more ? <Link href={more} scroll={false} className={`${buttonVariants({ size: "lg" })} mt-4 w-full`}>Show older</Link> : null}
    </div>
  );
}
