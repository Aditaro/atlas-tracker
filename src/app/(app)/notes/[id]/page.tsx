import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Pin } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ActButton } from "@/components/ui/act-button";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { Meter, Row, Rows } from "@/components/ui/rows";
import { requireUser } from "@/lib/auth";
import { dateTitle } from "@/lib/dates";
import { isUuid } from "@/lib/ids";
import { linkWikilinks } from "@/lib/notes";
import { getNote } from "@/lib/queries/notes";

export const metadata = { title: "Note" };

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const note = await getNote(user.id, id);
  if (!note) notFound();
  const title = dateTitle(note.title), felt = ([["mood", note.mood], ["energy", note.energy]] as const).filter(([, n]) => n);

  return (
    <div className="max-w-[42rem]">
      <ModuleHeader module="notes" title={title} back={{ href: "/notes", label: "Notes" }} actions={
        <>
          <Link href={`/notes/${id}/edit`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Edit ${title}`}><Pencil className="size-[1.125rem]" /></Link>
          <ActButton icon="delete" url={`/api/notes/${id}`} method="DELETE" goTo="/notes" ask={`Delete “${title}”? Its links and any decision made from it go too. Only an earlier backup can bring it back.`} preview={note.bodyMd} aria-label={`Delete ${title}`}>Delete</ActButton>
        </>
      } />
      <article>
        <p className="flex flex-wrap items-center gap-x-3 text-[0.8125rem] text-text-muted">
          <span>{note.kind === "journal" ? "Journal" : "Note"}{note.date && note.date !== note.title ? `, ${dateTitle(note.date)}` : ""}</span>
          {note.pinned ? <span className="flex items-center gap-1"><Pin className="size-3.5" aria-hidden />Pinned</span> : null}
          {note.tags.map((t) => <Link key={t} href={`/notes?tag=${encodeURIComponent(t)}`} className="inline-flex min-h-11 items-center text-mind">#{t}</Link>)}
        </p>
        {felt.length ? <div className="mt-3 grid grid-cols-2 gap-6">{felt.map(([name, n]) => <div key={name}><p className="mb-1.5 text-[0.8125rem] text-text-secondary first-letter:uppercase">{`${name} ${n}/5`}</p><Meter filled={n!} of={5} label={`${name} ${n}/5`} className="bg-mind" /></div>)}</div> : null}
        <div className="prose mt-5 [&_h1]:text-xl! text-base! leading-[1.7]! text-text!"><ReactMarkdown remarkPlugins={[remarkGfm]}>{linkWikilinks(note.bodyMd, new Map(note.links.filter((l) => l.targetId).map((l) => [l.title, l.targetId as string])))}</ReactMarkdown></div>
      </article>
      <div className="panels mt-8 space-y-4 empty:hidden">
        {note.links.length ? <LinkSection title="Links from this note">{note.links.map((link) => <Row key={link.title} href={link.targetId ? `/notes/${link.targetId}` : undefined} title={dateTitle(link.title)} detail={link.targetId ? undefined : "Not created yet"} />)}</LinkSection> : null}
        {note.backlinks.length ? <LinkSection title="Backlinks">{note.backlinks.map((link) => <Row key={link.id} href={`/notes/${link.id}`} title={dateTitle(link.title)} />)}</LinkSection> : null}
      </div>
    </div>
  );
}

function LinkSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><CardHeader title={title} /><Rows>{children}</Rows></section>;
}
