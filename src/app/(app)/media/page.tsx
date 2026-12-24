import { Download, Plus } from "lucide-react";
import Link from "next/link";
import { MediaGrid, type MediaCardRow } from "@/components/media/media-grid";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { anilistOn } from "@/lib/anilist";
import { requireUser } from "@/lib/auth";
import { KIND_LABEL, MEDIA_KINDS, MEDIA_STATUSES, STATUS_LABEL } from "@/lib/media-shared";
import { getMediaList, getMediaTally } from "@/lib/queries/media";

export const metadata = { title: "Media" };

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ status?: string; kind?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const tally = await getMediaTally(user.id);
  const kind = MEDIA_KINDS.find((k) => k === params.kind);
  const of = (status: string) => tally.filter((t) => t.status === status && (!kind || t.kind === kind)).reduce((n, t) => n + t.n, 0);
  const kinds = MEDIA_KINDS.filter((k) => tally.some((t) => t.kind === k));
  // Open on the first list that has something in it.
  const status = MEDIA_STATUSES.find((s) => s === params.status) ?? MEDIA_STATUSES.find((s) => of(s) > 0) ?? "in_progress";
  const items = (await getMediaList(user.id, status, kind)) as MediaCardRow[];
  const href = (s: string, k?: string) => `/media?status=${s}${k ? `&kind=${k}` : ""}`;

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader module="media" title="Media" />
        <div className="mt-3 flex gap-2">
          {anilistOn() ? <Link href="/media/import" className={buttonVariants({ size: "sm" })}><Download className="size-4" />Import</Link> : null}
          <Link href="/media/new" className={buttonVariants({ size: "sm", variant: "primary" })}><Plus className="size-4" />Add</Link>
        </div>
      </div>
      {tally.length === 0 ? (
        <Card className="mt-4"><EmptyState message="Keep a list of what you watch, read and play, with your progress and score." action={<span className="flex justify-center gap-2"><Link href="/media/new" className={buttonVariants({ size: "sm", variant: "primary" })}>Add something</Link>{anilistOn() ? <Link href="/media/import" className={buttonVariants({ size: "sm" })}>Import from AniList</Link> : null}</span>} /></Card>
      ) : (
        <>
          <nav aria-label="Lists" className="mt-4 grid grid-cols-5 gap-1 rounded-card bg-surface p-1">
            {MEDIA_STATUSES.map((s) => (
              <Link key={s} href={href(s, kind)} aria-current={s === status ? "page" : undefined} className={`press flex min-h-14 flex-col items-center justify-center rounded-lg text-xs ${s === status ? "bg-surface-3 font-medium text-text" : "text-text-secondary"}`}>
                <span data-numeric className="font-display text-lg leading-tight font-semibold">{of(s)}</span>{STATUS_LABEL[s]}
              </Link>
            ))}
          </nav>
          {kinds.length > 1 ? <nav aria-label="Type" className="mt-2 flex flex-wrap gap-x-5 text-sm">{[undefined, ...kinds].map((k) => <Link key={k ?? ""} href={href(status, k)} aria-current={k === kind ? "page" : undefined} className={`inline-flex min-h-11 items-center ${k === kind ? "font-semibold text-text underline decoration-accent decoration-2 underline-offset-8" : "text-text-secondary"}`}>{k ? KIND_LABEL[k] : "All"}</Link>)}</nav> : null}
          {items.length ? <MediaGrid items={items} /> : <p className="py-10 text-center text-sm text-text-muted">Nothing on this list.</p>}
        </>
      )}
    </div>
  );
}
