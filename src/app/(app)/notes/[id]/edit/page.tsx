import { notFound } from "next/navigation";
import { NoteForm } from "@/components/notes/note-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getNote } from "@/lib/queries/notes";

export const metadata = { title: "Edit note" };

export default async function EditNotePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const note = await getNote(user.id, id);
  if (!note) notFound();
  return <div><ModuleHeader module="notes" title="Edit note" back={{ href: `/notes/${id}`, label: "Note" }} /><NoteForm initial={{ id: note.id, title: note.title, bodyMd: note.bodyMd, kind: note.kind, date: note.date, pinned: note.pinned, mood: note.mood, energy: note.energy, tags: note.tags.join(", ") }} /></div>;
}
