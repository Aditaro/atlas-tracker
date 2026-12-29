import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ActButton } from "@/components/ui/act-button";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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

  return <div>
    <ModuleHeader module="notes" title={note.kind === "journal" ? "Journal" : "Note"} back={{ href: "/notes", label: "Notes" }} actions={<><Link href={`/notes/${id}/edit`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Edit ${dateTitle(note.title)}`}><Pencil className="size-[1.125rem]" /></Link><ActButton icon="delete" url={`/api/notes/${id}`} method="DELETE" goTo="/notes" ask={`Delete “${dateTitle(note.title)}”? Its links and any decision made from it go too. Only an earlier backup can bring it back.`} preview={note.bodyMd} aria-label={`Delete ${dateTitle(note.title)}`}>Delete</ActButton></>} />
    <article className="mt-4"><h2 className="font-display text-2xl font-bold">{dateTitle(note.title)}</h2><p className="mt-1 text-xs text-text-muted">{note.kind === "journal" ? "Journal" : "Note"}{note.date && note.date !== note.title ? ` · ${dateTitle(note.date)}` : ""}{note.pinned ? " · pinned" : ""}{note.mood ? ` · mood ${note.mood}/5` : ""}{note.energy ? ` · energy ${note.energy}/5` : ""}</p>{note.tags.length ? <p className="mt-1 text-xs text-text-muted">{note.tags.map((t) => <Link key={t} href={`/notes?tag=${encodeURIComponent(t)}`} className="mr-2 hover:text-accent">#{t}</Link>)}</p> : null}<Card className="prose mt-4"><ReactMarkdown remarkPlugins={[remarkGfm]}>{linkWikilinks(note.bodyMd, new Map(note.links.filter((l) => l.targetId).map((l) => [l.title, l.targetId as string])))}</ReactMarkdown></Card></article>
    {note.links.length ? <LinkSection title="Links from this note"><ul>{note.links.map((link) => <li key={link.title}>{link.targetId ? <Link href={`/notes/${link.targetId}`} className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">{dateTitle(link.title)}</Link> : <span className="text-sm text-text-muted">{link.title} <span className="text-xs">(not created yet)</span></span>}</li>)}</ul></LinkSection> : null}
    {note.backlinks.length ? <LinkSection title="Backlinks"><ul>{note.backlinks.map((link) => <li key={link.id}><Link href={`/notes/${link.id}`} className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">{dateTitle(link.title)}</Link></li>)}</ul></LinkSection> : null}
  </div>;
}

function LinkSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mt-5"><h2 className="mb-2 text-sm font-semibold text-text-secondary">{title}</h2><Card>{children}</Card></section>;
}
