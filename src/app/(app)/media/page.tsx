import { and, count, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { Download, Plus } from "lucide-react";
import Link from "next/link";
import { MediaGrid, type MediaCardRow } from "@/components/media/media-grid";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { db } from "@/db";
import { mediaItems } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { MEDIA_KINDS, MEDIA_STATUSES, STATUS_LABEL } from "@/lib/media-shared";

export const metadata = { title: "Media" };

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ status?: string; kind?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const mine = eq(mediaItems.userId, user.id);
  const [tally, [{ missing }]] = await Promise.all([
    db.select({ status: mediaItems.status, kind: mediaItems.kind, n: count() }).from(mediaItems).where(mine).groupBy(mediaItems.status, mediaItems.kind),
    db.select({ missing: count() }).from(mediaItems).where(and(mine, isNotNull(mediaItems.anilistId), isNull(mediaItems.coverFileId))),
  ]);
  const kind = MEDIA_KINDS.find((k) => k === params.kind);
  const of = (status: string) => tally.filter((t) => t.status === status && (!kind || t.kind === kind)).reduce((n, t) => n + t.n, 0);
  const kinds = MEDIA_KINDS.filter((k) => tally.some((t) => t.kind === k));
  // Open on the first list that has something in it.
  const status = MEDIA_STATUSES.find((s) => s === params.status) ?? MEDIA_STATUSES.find((s) => of(s) > 0) ?? "in_progress";
  const items = (await db.select().from(mediaItems).where(and(mine, eq(mediaItems.status, status), kind ? eq(mediaItems.kind, kind) : undefined)).orderBy(desc(mediaItems.updatedAt), mediaItems.title)) as MediaCardRow[];
  const href = (s: string, k?: string) => `/media?status=${s}${k ? `&kind=${k}` : ""}`;
  const pill = (on: boolean) => `inline-flex min-h-11 shrink-0 items-center rounded-full border px-3.5 text-sm capitalize ${on ? "border-accent bg-accent/15 text-text" : "border-border text-text-secondary"}`;

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader module="media" title="Media" />
        <div className="mt-3 flex gap-2">
          <Link href="/media/import" className={buttonVariants({ size: "sm" })}><Download className="size-4" />Import</Link>
          <Link href="/media/new" className={buttonVariants({ size: "sm", variant: "primary" })}><Plus className="size-4" />Add</Link>
        </div>
      </div>
      {tally.length === 0 ? (
        <Card className="mt-4"><EmptyState message="Search for something you're watching or reading, or bring your lists over from AniList." action={<span className="flex justify-center gap-2"><Link href="/media/new" className={buttonVariants({ size: "sm", variant: "primary" })}>Add something</Link><Link href="/media/import" className={buttonVariants({ size: "sm" })}>Import from AniList</Link></span>} /></Card>
      ) : (
        <>
          <nav aria-label="Lists" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {MEDIA_STATUSES.map((s) => <Link key={s} href={href(s, kind)} aria-current={s === status ? "page" : undefined} className={pill(s === status)}>{STATUS_LABEL[s]} <span data-numeric className="text-text-muted">{of(s)}</span></Link>)}
          </nav>
          {kinds.length > 1 ? <nav aria-label="Type" className="mt-2 flex flex-wrap gap-4 text-sm">{[undefined, ...kinds].map((k) => <Link key={k ?? ""} href={href(status, k)} aria-current={k === kind ? "page" : undefined} className={`py-2 capitalize ${k === kind ? "font-semibold text-text" : "text-text-secondary"}`}>{k ?? "All"}</Link>)}</nav> : null}
          {items.length ? <MediaGrid items={items} missingCovers={missing > 0} /> : <p className="py-10 text-center text-sm text-text-muted">Nothing on this list.</p>}
        </>
      )}
    </div>
  );
}
