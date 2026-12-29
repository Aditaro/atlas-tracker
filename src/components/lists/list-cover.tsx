import Link from "next/link";
import { tint } from "@/components/ui/rows";
import { cn } from "@/lib/cn";
import { howManyItems } from "@/lib/lists-shared";

/** A list as a cover: the pictures in it, or its name on a tint with the newest things in it underneath. */
export function ListCover({ list: { id, name, count, pictures, names } }: { list: { id: string; name: string; count: number; pictures: string[]; names: string[] } }) {
  return (
    <Link href={`/notes/lists/${id}`} className="press block">
      {pictures.length ? (
        <span className="grid aspect-[4/5] auto-rows-fr grid-cols-2 gap-0.5 overflow-hidden rounded-card">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated */}
          {pictures.map((file, i) => <img key={file} src={`/api/files/${file}`} alt="" loading="lazy" className={cn("size-full min-h-0 bg-surface-2 object-cover", (pictures.length < 3 || (pictures.length === 3 && i === 0)) && "col-span-2")} />)}
        </span>
      ) : (
        <span className="relative flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-card p-3" style={{ background: tint("mind").background }}>
          <span aria-hidden className="absolute -right-2 -bottom-10 font-display text-[11rem] leading-none font-bold text-mind/20">{[...name][0].toUpperCase()}</span>
          <span className="relative line-clamp-4 font-display text-xl leading-6 font-bold break-words text-text">{name}</span>
          <span aria-hidden className="relative space-y-0.5 text-xs text-text-secondary">{names.map((item, i) => <span key={i} className="block truncate">{item}</span>)}</span>
        </span>
      )}
      <span className="mt-1.5 block">
        {pictures.length ? <span className="line-clamp-2 text-[0.9375rem] leading-5 font-medium break-words">{name}</span> : null}
        <span data-numeric className="text-[0.8125rem] text-text-muted">{howManyItems(count)}</span>
      </span>
    </Link>
  );
}
