import Link from "next/link";
import { ExternalLink, Pencil } from "lucide-react";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { siteOf, webLink } from "@/lib/lists-shared";

/** The picture, or the first letter on a quiet tile. */
export function Picture({ fileId, title }: { fileId: string | null; title: string }) {
  return fileId ? (
    // eslint-disable-next-line @next/next/no-img-element -- private, authenticated
    <img src={`/api/files/${fileId}`} alt="" loading="lazy" className="aspect-square w-full bg-surface-2 object-cover" />
  ) : (
    <span aria-hidden className="grid aspect-square w-full place-items-center bg-surface-2 font-display text-4xl font-bold text-mind">{([...title][0] ?? "").toUpperCase()}</span>
  );
}

/** One thing kept. Tapping it opens its link, which on the phone means the phone's own browser. */
export function ItemCard({ listId, item }: { listId: string; item: { id: string; title: string; url: string | null; note: string | null; fileId: string | null } }) {
  const link = webLink(item.url), at = `/notes/lists/${listId}/items/${item.id}`;
  const about = (
    <>
      <Picture fileId={item.fileId} title={item.title} />
      <span className="block p-3 pb-0">
        <span className="line-clamp-3 text-sm font-medium break-words">{item.title}</span>
        {link ? <span className="mt-0.5 flex items-center gap-1 text-xs text-text-muted"><span className="truncate">{siteOf(link)}</span><ExternalLink className="size-3 shrink-0" aria-hidden /></span> : null}
      </span>
    </>
  );
  return (
    <li className="pop-in flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-surface shadow-[var(--shadow)]">
      {link ? <a href={link} target="_blank" rel="noopener noreferrer" className="press block hover:bg-surface-2">{about}</a> : <div>{about}</div>}
      {item.note ? <p className="mt-1 line-clamp-4 px-3 text-xs break-words whitespace-pre-line text-text-secondary">{item.note}</p> : null}
      <div className="mt-auto flex justify-end px-1">
        <Link href={at} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Edit ${item.title}`}><Pencil className="size-[1.125rem]" aria-hidden /></Link>
        <ActButton icon="delete" url={`/api/lists/${listId}/items/${item.id}`} method="DELETE" ask={`Delete “${item.title}”?`} preview={item.note} aria-label={`Delete ${item.title}`}>Delete</ActButton>
      </div>
    </li>
  );
}
