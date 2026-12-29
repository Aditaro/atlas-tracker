import { chip } from "@/components/ui/chip";
import Link from "next/link";
import { Bookmark, ClipboardCheck, Network, NotebookPen, Plus, Search, Sun } from "lucide-react";
import { ListCover } from "@/components/lists/list-cover";
import { ModuleHeader } from "@/components/module-scaffold";
import { JournalRows, LeadNote, NoteCards } from "@/components/notes/note-list";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getLists } from "@/lib/queries/lists";
import { getNotes, getNotesSummary, getNoteTags } from "@/lib/queries/notes";
import { dayStreak } from "@/lib/day-streak";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Notes" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[]; tag?: string | string[]; show?: string | string[] }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const tag = typeof params.tag === "string" ? params.tag : "";
  const looking = Boolean(query || tag);
  // The newest 60, then 60 more each time you ask, so this page stays quick however much you write.
  const show = Math.min(5_000, Math.max(60, Number(params.show) || 60));
  const [found, allTags, summary, lists] = await Promise.all([getNotes(user.id, query, tag, show + 1), getNoteTags(user.id), getNotesSummary(user.id), looking ? [] : getLists(user.id)]);
  const onDay = new Intl.DateTimeFormat("en-CA", { timeZone: user.timezone });
  const all = found.slice(0, show).map((note) => ({ ...note, day: note.date ?? onDay.format(note.updatedAt) }));
  const more = found.length > show ? `/notes?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(tag ? { tag } : {}), show: String(show + 60) })}` : null;
  const today = userToday(user.timezone);
  const run = dayStreak(summary.journalDates, today).current;
  const lead = looking ? undefined : (all.find((note) => note.pinned) ?? all.find((note) => note.kind === "note"));
  const journal = all.filter((note) => note !== lead && note.kind === "journal"), notes = all.filter((note) => note !== lead && note.kind === "note");
  const tags = allTags.length ? (
    <nav aria-label="Tags" className="-mx-4 flex gap-2 overflow-x-auto px-4">
      <Link href="/notes" className={`${chip(!tag)} shrink-0`}>All</Link>
      {allTags.map((t) => <Link key={t.tag} href={`/notes?tag=${encodeURIComponent(t.tag)}`} className={`${chip(tag === t.tag)} shrink-0`}>#{t.tag}</Link>)}
    </nav>
  ) : null;
  return (
    <div>
      <ModuleHeader module="notes" title="Notes" actions={<Link href="/notes/new" className={buttonVariants({ variant: "primary", size: "sm" })}><Plus className="size-4" />New</Link>} />
      <form className="relative mt-2" role="search">
        <label className="sr-only" htmlFor="note-search">Search notes</label>
        <input id="note-search" name="q" type="search" enterKeyHint="search" defaultValue={query} placeholder="Search notes" className="h-11 w-full rounded-card bg-surface-2 pr-12 pl-4 text-[0.9375rem]" />
        <button aria-label="Search" className="absolute top-0 right-0 grid size-11 place-items-center text-text-secondary"><Search className="size-5" aria-hidden /></button>
      </form>
      <nav aria-label="Notes tools" className="mt-1 flex justify-between gap-2">
        {([[`/notes/new?kind=journal&date=${today}`, "Journal", Sun], ["/notes/lists", "Lists", Bookmark], ["/notes/review", "Weekly review", ClipboardCheck], ["/notes/graph", "Links", Network]] as const).map(([href, name, Icon]) => (
          <Link key={name} href={href} className="press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 text-sm font-medium whitespace-nowrap text-text-secondary"><Icon className="size-4 text-mind max-[23rem]:hidden" aria-hidden />{name}</Link>
        ))}
      </nav>

      {looking && tags ? <div className="mt-2">{tags}</div> : null}
      {lead ? <div className="mt-3"><LeadNote note={lead} today={today} /></div> : null}
      <div className="panels mt-4 space-y-4 empty:hidden">
        {lists.length ? (
          <section>
            <CardHeader title="Your lists" />
            <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4">{lists.map((list) => <li key={list.id} className="w-32 shrink-0 snap-start"><ListCover list={list} /></li>)}</ul>
          </section>
        ) : null}
        {journal.length ? (
          <section>
            <CardHeader title="Journal" action={run > 1 ? <span className="text-[0.8125rem] font-medium text-spark">{run} days in a row</span> : undefined} />
            <JournalRows entries={journal} today={today} />
          </section>
        ) : null}
        {notes.length ? (
          <section>
            <CardHeader title={lead ? "More notes" : "Notes"} />
            {!looking && tags ? <div className="mb-3">{tags}</div> : null}
            <NoteCards notes={notes} today={today} />
          </section>
        ) : null}
      </div>
      {all.length ? null : looking
        ? <EmptyState icon={Search} family="mind" message="No notes match that." action={<Link href="/notes" className={buttonVariants({ size: "sm" })}>Show everything</Link>} />
        : <EmptyState icon={NotebookPen} family="mind" message="No notes yet. Start with one thought worth finding again." action={<Link href="/notes/new" className={buttonVariants({ size: "md" })}>Write a note</Link>} />}
      {more ? <Link href={more} scroll={false} className={`${buttonVariants({ size: "lg" })} mt-4 w-full`}>Show older notes</Link> : null}
    </div>
  );
}
