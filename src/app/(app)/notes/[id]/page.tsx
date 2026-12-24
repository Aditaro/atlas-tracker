import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { DeleteNote } from "@/components/notes/delete-note";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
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
    <div className="flex items-start justify-between gap-3"><ModuleHeader module="notes" title={note.kind === "journal" ? "Journal" : "Note"} back={{ href: "/notes", label: "Notes" }} /><Link href={`/notes/${id}/edit`} className={buttonVariants({ size: "sm" }) + " mt-3"}>Edit</Link></div>
    <article className="mt-4"><h2 className="font-display text-2xl font-bold">{note.title}</h2><p className="mt-1 text-xs text-text-muted">{note.kind === "journal" ? "Journal" : "Note"}{note.date ? ` · ${note.date}` : ""}{note.pinned ? " · pinned" : ""}{note.mood ? ` · mood ${note.mood}/5` : ""}{note.energy ? ` · energy ${note.energy}/5` : ""}</p>{note.tags.length ? <p className="mt-1 text-xs text-text-muted">{note.tags.map((t) => <Link key={t} href={`/notes?tag=${encodeURIComponent(t)}`} className="mr-2 hover:text-accent">#{t}</Link>)}</p> : null}<Card className="prose prose-sm mt-4 max-w-none break-words text-text prose-headings:text-text prose-p:text-text-secondary prose-strong:text-text prose-li:text-text-secondary prose-a:text-accent dark:prose-invert"><ReactMarkdown remarkPlugins={[remarkGfm]}>{linkWikilinks(note.bodyMd, new Map(note.links.filter((l) => l.targetId).map((l) => [l.title, l.targetId as string])))}</ReactMarkdown></Card></article>
    {note.links.length ? <LinkSection title="Links from this note"><ul className="space-y-2">{note.links.map((link) => <li key={link.title}>{link.targetId ? <Link href={`/notes/${link.targetId}`} className="text-sm text-accent hover:underline">{link.title}</Link> : <span className="text-sm text-text-muted">{link.title} <span className="text-xs">(not created yet)</span></span>}</li>)}</ul></LinkSection> : null}
    {note.backlinks.length ? <LinkSection title="Backlinks"><ul className="space-y-2">{note.backlinks.map((link) => <li key={link.id}><Link href={`/notes/${link.id}`} className="text-sm text-accent hover:underline">{link.title}</Link></li>)}</ul></LinkSection> : null}
    <div className="mt-6"><DeleteNote id={id} /></div>
  </div>;
}

function LinkSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mt-5"><h2 className="mb-2 text-sm font-semibold text-text-secondary">{title}</h2><Card>{children}</Card></section>;
}
