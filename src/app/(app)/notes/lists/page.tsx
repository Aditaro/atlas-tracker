import Link from "next/link";
import { ListForm } from "@/components/lists/list-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { howManyItems } from "@/lib/lists-shared";
import { getLists } from "@/lib/queries/lists";

export const metadata = { title: "Lists" };

export default async function ListsPage() {
  const user = await requireUser();
  const lists = await getLists(user.id);
  return (
    <div>
      <ModuleHeader module="notes" title="Lists" back={{ href: "/notes", label: "Notes" }} />
      <ListForm />
      {lists.length ? (
        <ul className="mt-5 space-y-3">
          {lists.map((list) => (
            <li key={list.id}>
              <Link href={`/notes/lists/${list.id}`} className="press flex min-h-16 items-center justify-between gap-3 rounded-card border border-border bg-surface p-4 shadow-[var(--shadow)] hover:bg-surface-2">
                <span className="min-w-0"><span className="line-clamp-2 font-medium break-words">{list.name}</span><span data-numeric className="mt-0.5 block text-xs text-text-muted">{howManyItems(list.count)}</span></span>
                {list.pictures.length ? (
                  <span className="flex shrink-0 -space-x-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated */}
                    {list.pictures.map((id) => <img key={id} src={`/api/files/${id}`} alt="" loading="lazy" className="size-11 rounded-lg border-2 border-surface bg-surface-2 object-cover" />)}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : <Card className="mt-5"><EmptyState message="Watches you like, books to read, places to eat. Name a list and start keeping them." /></Card>}
    </div>
  );
}
