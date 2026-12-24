"use client";

import Link from "next/link";
import { Plus, Star } from "lucide-react";
import { useMediaCounts } from "@/components/media/use-media-counts";
import { FormError } from "@/components/ui/form";
import { KIND_LABEL, MEDIA_KINDS, type MEDIA_STATUSES } from "@/lib/media-shared";

export type MediaCardRow = {
  id: string; kind: (typeof MEDIA_KINDS)[number]; title: string; status: (typeof MEDIA_STATUSES)[number];
  done: number; total: number | null; rating: number | null; progress: string | null;
};
const counted = (kind: string) => kind === "anime" || kind === "show" || kind === "manga" || kind === "book";

/** A box per title, in a section per type. */
export function MediaGrid({ items }: { items: MediaCardRow[] }) {
  const { counts, error, next } = useMediaCounts();
  return (
    <>
      <FormError error={error} />
      {MEDIA_KINDS.map((kind) => ({ kind, titles: items.filter((i) => i.kind === kind) })).filter((g) => g.titles.length).map(({ kind, titles }) => (
        <section key={kind} aria-labelledby={`media-${kind}`} className="mt-5">
          <h2 id={`media-${kind}`} className="mb-2 flex items-baseline gap-2 text-sm font-semibold text-text-secondary">{KIND_LABEL[kind]} <span data-numeric className="text-xs font-normal text-text-muted">{titles.length}</span></h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {titles.map((item) => {
              const done = counts[item.id] ?? item.done;
              const more = counted(item.kind) && item.status !== "completed" && (item.total === null || done < item.total);
              const said = counted(item.kind) && (done > 0 || item.total) ? `${done}${item.total ? `/${item.total}` : ""}` : item.progress;
              return (
                <li key={item.id} className="relative flex min-h-28 min-w-0 flex-col overflow-hidden rounded-card bg-surface">
                  <Link href={`/media/${item.id}`} className="flex flex-1 flex-col justify-between gap-2 p-3">
                    <span className="line-clamp-3 text-sm leading-snug font-medium break-words">{item.title}</span>
                    <span className={`flex min-h-6 items-center gap-2 text-xs text-text-muted ${more ? "pr-10" : ""}`}>
                      {said ? <span data-numeric className="truncate">{said}</span> : null}
                      {item.rating ? <span data-numeric className="flex items-center gap-0.5"><Star className="size-3 fill-current" aria-label="Rated" />{item.rating}</span> : null}
                    </span>
                  </Link>
                  {item.total && item.status !== "completed" ? <span aria-hidden className="block h-1 bg-surface-3"><span className="block h-full bg-accent transition-[width] duration-300" style={{ width: `${Math.min(1, done / item.total) * 100}%` }} /></span> : null}
                  {more ? (
                    <button type="button" onClick={() => next(item)} aria-label={`One more of ${item.title}`} className="press absolute right-1 bottom-2 grid size-11 place-items-center rounded-full text-accent">
                      <Plus className="size-5" />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
