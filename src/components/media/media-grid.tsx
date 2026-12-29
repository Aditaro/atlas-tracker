"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus, Star } from "lucide-react";
import { Cover } from "@/components/media/cover";
import { useMediaCounts } from "@/components/media/use-media-counts";
import { FormError } from "@/components/ui/form";
import { hasSteps, KIND_ONE, progressText, type MEDIA_KINDS, type MEDIA_STATUSES } from "@/lib/media-shared";

export type MediaCardRow = {
  id: string; kind: (typeof MEDIA_KINDS)[number]; title: string; status: (typeof MEDIA_STATUSES)[number];
  done: number; total: number | null; rating: number | null; progress: string | null; coverFileId: string | null;
};

/** Covers, each with how far along you are and one tap for the next. The order holds while you tap, so nothing moves under your thumb. */
export function MediaGrid({ items, label }: { items: MediaCardRow[]; label: string }) {
  const { counts, error, next } = useMediaCounts();
  const [order] = useState(() => items.map((i) => i.id));
  const shown = items.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return (
    <div>
      <FormError error={error} />
      <ul aria-label={label} className="grid grid-cols-2 gap-x-3 min-[22rem]:grid-cols-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
        {shown.map((item) => {
          const done = counts[item.id] ?? item.done;
          const more = hasSteps(item.kind) && item.status !== "completed" && (item.total === null || done < item.total);
          const far = progressText({ ...item, done });
          return (
            <li key={item.id} className="min-w-0">
              <Link href={`/media/${item.id}`} className="press block">
                <Cover src={item.coverFileId && `/api/files/${item.coverFileId}`} title={item.title}>
                  {item.total && item.status !== "completed" ? <span aria-hidden className="absolute inset-x-0 bottom-0 block h-1.5 bg-surface-3"><span className="block h-full origin-left bg-accent transition-transform duration-300" style={{ transform: `scaleX(${Math.min(1, done / item.total)})` }} /></span> : null}
                </Cover>
                {item.coverFileId ? <span className="mt-1.5 line-clamp-2 text-[0.8125rem] leading-snug font-medium break-words">{item.title}</span> : null}
              </Link>
              <div className="flex items-start justify-between gap-1 pt-1 text-xs text-text-muted">
                <span className="min-w-0 pt-0.5">
                  <span className="block">{KIND_ONE[item.kind]}</span>
                  {far ? <span data-numeric className="line-clamp-3 font-medium break-words text-text-secondary">{far}</span> : null}
                  {item.rating ? <span data-numeric className="flex items-center gap-1"><Star className="size-3 fill-current" aria-label="Rated" />{item.rating}</span> : null}
                </span>
                {more ? (
                  <button type="button" onClick={() => next(item)} aria-label={`One more of ${item.title}`} className="press mt-0.5 grid size-11 shrink-0 place-items-center rounded-card bg-accent/12 text-accent hover:bg-accent/20">
                    <Plus className="size-5" />
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
