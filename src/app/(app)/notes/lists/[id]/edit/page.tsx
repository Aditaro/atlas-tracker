import { notFound } from "next/navigation";
import { ListForm } from "@/components/lists/list-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getList } from "@/lib/queries/lists";

export const metadata = { title: "Rename list" };

export default async function RenameListPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const list = isUuid(id) ? await getList(user.id, id) : null;
  if (!list) notFound();
  return (
    <div>
      <ModuleHeader module="notes" title="Rename list" back={{ href: `/notes/lists/${id}`, label: list.name }} />
      <ListForm initial={list} />
    </div>
  );
}
