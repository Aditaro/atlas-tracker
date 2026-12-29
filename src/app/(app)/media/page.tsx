import { Download, Film, Plus } from "lucide-react";
import Link from "next/link";
import { MediaGrid, type MediaCardRow } from "@/components/media/media-grid";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";
import { chip } from "@/components/ui/chip";
import { anilistOn } from "@/lib/anilist";
import { requireUser } from "@/lib/auth";
import { KIND_LABEL, MEDIA_KINDS, MEDIA_STATUSES, STATUS_LABEL } from "@/lib/media-shared";
import { getMediaList, getMediaTally } from "@/lib/queries/media";

export const metadata = { title: "Media" };

const EMPTY: Record<(typeof MEDIA_STATUSES)[number], string> = {
  in_progress: "You're not in the middle of anything.", planned: "Nothing saved for later.", completed: "Nothing finished yet.", paused: "Nothing on hold.", dropped: "You haven't given up on anything.",
};

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ status?: string; kind?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const tally = await getMediaTally(user.id);
  const kind = MEDIA_KINDS.find((k) => k === params.kind);
  const of = (status: string) => tally.filter((t) => t.status === status && (!kind || t.kind === kind)).reduce((n, t) => n + t.n, 0);
  // Open on the first list that has something in it.
  const status = MEDIA_STATUSES.find((s) => s === params.status) ?? MEDIA_STATUSES.find((s) => of(s) > 0) ?? "in_progress";
  const inList = (k?: string) => tally.filter((t) => t.status === status && (!k || t.kind === k)).reduce((n, t) => n + t.n, 0);
  // Types on this list, and the one you picked even where it has none.
  const kinds = MEDIA_KINDS.filter((k) => k === kind || inList(k) > 0);
  const items = (await getMediaList(user.id, status, kind)) as MediaCardRow[];
  const href = (s: string, k?: string) => `/media?status=${s}${k ? `&kind=${k}` : ""}`;

  return (
    <div>
      <ModuleHeader module="media" title="Media" actions={<>
        {anilistOn() ? <Link href="/media/import" className={buttonVariants({ size: "sm" })}><Download className="size-4" />Import</Link> : null}
        <Link href="/media/new" className={buttonVariants({ size: "sm", variant: "primary" })}><Plus className="size-4" />Add</Link>
      </>} />
      {tally.length === 0 ? (
        <EmptyState icon={Film} family="life" message="Keep a list of what you watch, read and play, with your progress and score." action={<span className="flex flex-wrap justify-center gap-2"><Link href="/media/new" className={buttonVariants({ variant: "primary" })}>Add something</Link>{anilistOn() ? <Link href="/media/import" className={buttonVariants()}>Import from AniList</Link> : null}</span>} />
      ) : (
        <>
          <nav aria-label="Lists" className="segs mt-3">
            {MEDIA_STATUSES.map((s) => (
              <Link key={s} href={href(s, kind)} aria-current={s === status ? "page" : undefined} className="press">
                <span className="-mx-1 py-1.5 text-xs"><span data-numeric className="block font-display text-lg leading-tight font-bold">{of(s)}</span> {STATUS_LABEL[s]}</span>
              </Link>
            ))}
          </nav>
          {kinds.length > 1 || kind ? <nav aria-label="Type" className="mt-3 flex flex-wrap gap-2">{[undefined, ...kinds].map((k) => <Link key={k ?? ""} href={href(status, k)} aria-current={k === kind ? "page" : undefined} className={chip(k === kind)}>{k ? KIND_LABEL[k] : "All"} <span data-numeric className="text-xs text-text-muted">{inList(k)}</span></Link>)}</nav> : null}
          {items.length ? <div className="mt-6"><MediaGrid key={status} label={STATUS_LABEL[status]} items={items} /></div> : <EmptyState icon={Film} family="life" message={EMPTY[status]} action={<Link href="/media/new" className={buttonVariants()}>Add something</Link>} />}
        </>
      )}
    </div>
  );
}
