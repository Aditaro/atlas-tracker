import { Bookmark } from "lucide-react";
import { ListCover } from "@/components/lists/list-cover";
import { ListForm } from "@/components/lists/list-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getLists } from "@/lib/queries/lists";

export const metadata = { title: "Lists" };

export default async function ListsPage() {
  const user = await requireUser();
  const lists = await getLists(user.id);
  return (
    <div>
      <ModuleHeader module="notes" title="Lists" back={{ href: "/notes", label: "Notes" }} />
      {lists.length
        ? <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">{lists.map((list) => <li key={list.id} className="min-w-0"><ListCover list={list} /></li>)}</ul>
        : <EmptyState icon={Bookmark} family="mind" message="Watches you like, books to read, places to eat. Name a list and start keeping them." />}
      <div className="mt-8 max-w-md"><ListForm /></div>
    </div>
  );
}
