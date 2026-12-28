import Link from "next/link";
import { Bookmark, ClipboardCheck, Network, Plus, Search, Sun } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getNotes, getNotesSummary, getNoteTags } from "@/lib/queries/notes";
import { dayStreak } from "@/lib/day-streak";
import { userToday } from "@/lib/queries/today";

    export const metadata = { title: "Notes" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[]; tag?: string | string[]; show?: string | string[] }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const tag = typeof params.tag === "string" ? params.tag : "";
  // The newest 60, then 60 more each time you ask, so this page stays quick however much you write.
  const show = Math.min(5_000, Math.max(60, Number(params.show) || 60));
  const [found, allTags, summary] = await Promise.all([getNotes(user.id, query, tag, show + 1), getNoteTags(user.id), getNotesSummary(user.id)]);
  const notes = found.slice(0, show);
  const more = found.length > show ? `/notes?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(tag ? { tag } : {}), show: String(show + 60) })}` : null;
  const today = userToday(user.timezone);
  const journalRun = dayStreak(summary.journalDates, today);
      return (
        <div>
          <div className="flex items-start justify-between gap-3">
            <ModuleHeader module="notes" title="Notes" />
            <Link href="/notes/new" className={`${buttonVariants({ variant: "primary", size: "sm" })} mt-3`}><Plus className="size-4" />New</Link>
          </div>
          <nav aria-label="Notes tools" className="mt-3 flex flex-wrap gap-2">
            <Link href={`/notes/new?kind=journal&date=${today}`} className={buttonVariants({ size: "sm" })}><Sun className="size-4" />Journal</Link>
            <Link href="/notes/lists" className={buttonVariants({ size: "sm" })}><Bookmark className="size-4" />Lists</Link>
            <Link href="/notes/review" className={buttonVariants({ size: "sm" })}><ClipboardCheck className="size-4" />Weekly review</Link>
            <Link href="/notes/graph" className={buttonVariants({ size: "sm" })}><Network className="size-4" />Links</Link>
          </nav>
          {journalRun.current > 1 ? <p className="mt-2 text-sm font-medium text-spark">{journalRun.current} days of journalling in a row</p> : null}
          <form className="mt-4 flex gap-2" role="search">
            <label className="sr-only" htmlFor="note-search">Search notes</label>
            <div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute top-3 left-3 size-4 text-text-muted" /><input id="note-search" name="q" defaultValue={query} placeholder="Search notes" className="h-11 w-full rounded-lg border border-border bg-surface-2 pr-3 pl-9 text-sm outline-none focus:border-accent" /></div>
            <button className={buttonVariants({ size: "md" })}>Search</button>
          </form>
          {allTags.length ? <nav aria-label="Tags" className="mt-3 flex flex-wrap gap-2 text-sm"><Link href="/notes" className={`rounded-full border px-3 py-1 ${!tag ? "border-accent text-accent" : "border-border"}`}>All</Link>{allTags.map((t) => <Link key={t.tag} href={`/notes?tag=${encodeURIComponent(t.tag)}`} className={`rounded-full border px-3 py-1 ${tag === t.tag ? "border-accent text-accent" : "border-border"}`}>#{t.tag}</Link>)}</nav> : null}
          {notes.length === 0 ? <Card className="mt-4"><EmptyState message={query ? "No notes match that search." : "No notes yet. Start with one thought worth finding again."} action={!query ? <Link href="/notes/new" className={buttonVariants({ variant: "primary", size: "sm" })}>Write a note</Link> : undefined} /></Card> : <ul className="mt-4 space-y-3">{notes.map((note) => <li key={note.id}><Link href={`/notes/${note.id}`} className="block rounded-card border border-border bg-surface p-4 transition-colors hover:bg-surface-2"><div className="flex items-start justify-between gap-3"><span className="min-w-0"><span className="block truncate font-medium">{note.pinned ? "Pinned · " : ""}{note.title}</span><span className="mt-0.5 block text-xs text-text-muted">{note.kind === "journal" ? "Journal" : "Note"}{note.date ? ` · ${note.date}` : ""}{note.linkCount ? ` · ${note.linkCount} link${note.linkCount === 1 ? "" : "s"}` : ""}{note.mood ? ` · mood ${note.mood}/5` : ""}{note.tags.length ? ` · ${note.tags.map((t) => `#${t}`).join(" ")}` : ""}</span></span><time dateTime={note.updatedAt.toISOString()} className="shrink-0 text-xs text-text-muted">{note.updatedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: user.timezone })}</time></div></Link></li>)}</ul>}
          {more ? <Link href={more} scroll={false} className={`${buttonVariants({ size: "lg" })} mt-4 w-full`}>Show older notes</Link> : null}
        </div>
      );
}
