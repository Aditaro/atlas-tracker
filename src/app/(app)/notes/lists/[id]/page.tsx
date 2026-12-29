import Link from "next/link";
import { notFound } from "next/navigation";
import { Bookmark, Pencil, Search } from "lucide-react";
import { ItemPicture, ItemRow } from "@/components/lists/item-card";
import { AddItem } from "@/components/lists/list-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";
import { INPUT_CLASS } from "@/components/ui/form";
import { Rows } from "@/components/ui/rows";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { howManyItems } from "@/lib/lists-shared";
import { getList, getListItems } from "@/lib/queries/lists";

export const metadata = { title: "List" };

/** Few enough to look through without a search box. */
const A_DOZEN = 12;

export default async function ListPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string | string[] }> }) {
  const user = await requireUser();
  const [{ id }, { q }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const [list, items] = await Promise.all([getList(user.id, id), getListItems(user.id, id)]);
  if (!list) notFound();
  const query = typeof q === "string" ? q.trim() : "", words = query.toLowerCase();
  const shown = words ? items.filter((item) => [item.title, item.url, item.note].some((text) => text?.toLowerCase().includes(words))) : items;
  const pictured = shown.filter((item) => item.fileId), rest = shown.filter((item) => !item.fileId);
  return (
    <div>
      <ModuleHeader module="notes" title={list.name} back={{ href: "/notes/lists", label: "Lists" }} actions={
        <>
          <Link href={`/notes/lists/${id}/edit`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Rename ${list.name}`}><Pencil className="size-[1.125rem]" aria-hidden /></Link>
          <ActButton icon="delete" url={`/api/lists/${id}`} method="DELETE" goTo="/notes/lists" ask={`Delete “${list.name}”?${items.length ? ` ${howManyItems(items.length)} will go with it.` : ""}`} aria-label={`Delete ${list.name}`}>Delete</ActButton>
        </>
      } />
      <AddItem listId={id} />
      {items.length > A_DOZEN || query ? (
        <form role="search" className="mt-3 flex items-end gap-2">
          <label className="sr-only" htmlFor="item-search">Search this list</label>
          <input id="item-search" name="q" type="search" defaultValue={query} placeholder="Search this list" className={`${INPUT_CLASS} min-w-0`} />
          <Button type="submit" className="shrink-0">Search</Button>
        </form>
      ) : null}
      {pictured.length ? <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">{pictured.map((item) => <ItemPicture key={item.id} listId={id} item={item} />)}</ul> : null}
      {rest.length ? <Rows className="mt-5">{rest.map((item) => <ItemRow key={item.id} listId={id} item={item} />)}</Rows> : null}
      {shown.length ? null : <EmptyState icon={query ? Search : Bookmark} family="mind" message={query ? "Nothing here matches that." : "Nothing here yet. Paste a link, or just type a name."} action={query ? <Link href={`/notes/lists/${id}`} className={buttonVariants({ size: "sm" })}>Show everything</Link> : undefined} />}
    </div>
  );
}
