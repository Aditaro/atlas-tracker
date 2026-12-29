import Link from "next/link";
import { ExternalLink, Pencil } from "lucide-react";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { siteOf, webLink } from "@/lib/lists-shared";

type Item = { id: string; title: string; url: string | null; note: string | null; fileId: string | null };

/** Tapping it opens its link, which on the phone means the phone's own browser. */
function Open({ link, className, children }: { link: string | null; className: string; children: React.ReactNode }) {
  return link ? <a href={link} target="_blank" rel="noopener noreferrer" className={`press ${className}`}>{children}</a> : <div className={className}>{children}</div>;
}

const Site = ({ link }: { link: string | null }) => link ? <span className="flex items-center gap-1 text-[0.8125rem] text-text-muted"><span className="truncate">{siteOf(link)}</span><ExternalLink className="size-3 shrink-0" aria-hidden /></span> : null;

function Actions({ listId, item }: { listId: string; item: Item }) {
  const at = `/lists/${listId}/items/${item.id}`;
  return (
    <span className="flex shrink-0">
      <Link href={`/notes${at}`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Edit ${item.title}`}><Pencil className="size-[1.125rem]" aria-hidden /></Link>
      <ActButton icon="delete" url={`/api${at}`} method="DELETE" ask={`Delete “${item.title}”?`} preview={item.note} aria-label={`Delete ${item.title}`}>Delete</ActButton>
    </span>
  );
}

/** One thing with a picture: the picture leads. */
export function ItemPicture({ listId, item }: { listId: string; item: Item }) {
  const link = webLink(item.url);
  return (
    <li className="min-w-0">
      <Open link={link} className="block">
        {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated */}
        <img src={`/api/files/${item.fileId}`} alt="" loading="lazy" className="aspect-square w-full rounded-card bg-surface-2 object-cover" />
        <span className="mt-2 line-clamp-3 text-[0.9375rem] leading-5 font-medium break-words">{item.title}</span>
        <Site link={link} />
      </Open>
      {item.note ? <p className="mt-1 line-clamp-4 text-[0.8125rem] break-words whitespace-pre-line text-text-secondary">{item.note}</p> : null}
      <div className="-ml-3"><Actions listId={listId} item={item} /></div>
    </li>
  );
}

/** One thing without a picture: a line. */
export function ItemRow({ listId, item }: { listId: string; item: Item }) {
  const link = webLink(item.url);
  return (
    <li className="flex items-center gap-1">
      <Open link={link} className="min-h-14 min-w-0 flex-1 content-center py-2.5">
        <span className="line-clamp-3 text-[0.9375rem] leading-5 font-medium break-words">{item.title}</span>
        <Site link={link} />
        {item.note ? <span className="mt-0.5 line-clamp-4 text-[0.8125rem] break-words whitespace-pre-line text-text-secondary">{item.note}</span> : null}
      </Open>
      <Actions listId={listId} item={item} />
    </li>
  );
}
