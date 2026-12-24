import { NoteForm } from "@/components/notes/note-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { getJournalNoteId } from "@/lib/queries/notes";
import { userToday } from "@/lib/queries/today";
import { redirect } from "next/navigation";
import { weeklyReviewTemplate } from "@/lib/reflection";

export const metadata = { title: "New note" };

export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string; date?: string; template?: string; week?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const journal = params.kind === "journal";
  const weekly = params.template === "weekly" && Boolean(params.week && isValidDateString(params.week));
  const date = params.date && isValidDateString(params.date) ? params.date : journal ? userToday(user.timezone) : null;
  if (journal && date) {
    const existing = await getJournalNoteId(user.id, date);
    if (existing) redirect(`/notes/${existing}/edit`);
  }
  return (
    <div>
      <ModuleHeader
        module="notes"
        title={journal ? "Journal" : "New note"}
        back={{ href: "/notes", label: "Notes" }}
      />
      <NoteForm initial={journal ? { title: date ?? "", bodyMd: "", kind: "journal", date, pinned: false } : weekly ? { title: `Weekly review — week of ${params.week}`, bodyMd: weeklyReviewTemplate(params.week!), kind: "note", date: params.week!, pinned: false } : undefined} />
    </div>
  );
}
