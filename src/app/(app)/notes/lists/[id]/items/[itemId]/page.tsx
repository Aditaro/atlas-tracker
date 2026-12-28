import { notFound } from "next/navigation";
import { ItemForm } from "@/components/lists/list-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getListItem } from "@/lib/queries/lists";

export const metadata = { title: "Edit item" };

export default async function EditItemPage({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const user = await requireUser();
  const { id, itemId } = await params;
  const item = isUuid(id) && isUuid(itemId) ? await getListItem(user.id, id, itemId) : null;
  if (!item) notFound();
  return (
    <div>
      <ModuleHeader module="notes" title="Edit item" back={{ href: `/notes/lists/${id}`, label: "the list" }} />
      <ItemForm listId={id} item={{ id: item.id, title: item.title, url: item.url, note: item.note, fileId: item.fileId }} />
    </div>
  );
}
