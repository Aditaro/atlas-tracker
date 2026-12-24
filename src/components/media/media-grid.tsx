"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Plus, Star } from "lucide-react";
import { FormError } from "@/components/ui/form";
import { jsonRequest } from "@/lib/api-client";
import type { MEDIA_KINDS, MEDIA_STATUSES } from "@/lib/media-shared";

export type MediaCardRow = {
  id: string; kind: (typeof MEDIA_KINDS)[number]; title: string; status: (typeof MEDIA_STATUSES)[number];
  done: number; total: number | null; rating: number | null; coverFileId: string | null; progress: string | null;
};
const counted = (kind: string) => kind === "anime" || kind === "show" || kind === "manga" || kind === "book";

export function MediaGrid({ items, missingCovers }: { items: MediaCardRow[]; missingCovers: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const fetching = useRef(false);
  const wanted = useRef<Record<string, { count: number; saved: number; sending: boolean }>>({});

  // After adding or importing, bring the covers onto this device a few at a time.
  useEffect(() => {
    if (!missingCovers || fetching.current) return;
    fetching.current = true;
    let stop = false;
    (async () => {
      for (let i = 0; i < 80 && !stop; i++) {
        const res = await jsonRequest("/api/media/covers", "POST");
        if (!res.ok || !res.body?.saved) break;
        router.refresh();
        await new Promise((r) => setTimeout(r, 2_500)); // AniList allows 30 requests a minute
      }
      fetching.current = false;
    })();
    return () => { stop = true; };
  }, [missingCovers, router]);

  async function next(item: MediaCardRow) {
    // Tapping fast must end on the last number, so each title sends one request at a time, always its newest count.
    const w = (wanted.current[item.id] ??= { count: item.done, saved: item.done, sending: false });
    w.count++;
    setCounts((c) => ({ ...c, [item.id]: w.count }));
    navigator.vibrate?.(10);
    if (w.sending) return;
    w.sending = true;
    while (w.saved < w.count) {
      const done = w.count;
      const finished = item.total !== null && done >= item.total;
      const res = await jsonRequest(`/api/media/${item.id}`, "PATCH", { done, ...(finished ? { status: "completed" } : item.status === "planned" ? { status: "in_progress" } : {}) });
      if (!res.ok) {
        w.count = w.saved;
        setCounts((c) => ({ ...c, [item.id]: w.saved }));
        setError(`${item.title} didn't save. It's back to ${w.saved}, so tap again.`);
        break;
      }
      w.saved = done;
      setError(null);
    }
    w.sending = false;
    router.refresh();
  }

  return (
    <>
      <FormError error={error} />
      <ul className="mt-4 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5 lg:grid-cols-6">
        {items.map((item) => {
          const done = counts[item.id] ?? item.done;
          const more = counted(item.kind) && item.status !== "completed" && (item.total === null || done < item.total);
          return (
            <li key={item.id} className="relative min-w-0">
              <Link href={`/media/${item.id}`} className="block">
                <span className="grid aspect-[2/3] place-items-center overflow-hidden rounded-lg bg-surface-2 p-2 text-center text-xs text-text-muted" style={item.coverFileId ? { padding: 0 } : undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- private, stored on this device */}
                  {item.coverFileId ? <img src={`/api/files/${item.coverFileId}`} alt="" loading="lazy" className="size-full object-cover" /> : item.title}
                </span>
                <span className="mt-1.5 line-clamp-2 text-xs leading-snug font-medium">{item.title}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-text-muted">
                  {counted(item.kind) && (done > 0 || item.total) ? <span data-numeric>{done}{item.total ? `/${item.total}` : ""}</span> : item.progress ?? item.kind}
                  {item.rating ? <span data-numeric className="flex items-center gap-0.5"><Star className="size-3 fill-current" aria-label="Rated" />{item.rating}</span> : null}
                </span>
              </Link>
              {more ? (
                <button type="button" onClick={() => next(item)} aria-label={`One more of ${item.title}`} className="absolute top-1 right-1 grid size-11 place-items-center rounded-full bg-bg/85 text-text active:scale-95">
                  <Plus className="size-5" />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
