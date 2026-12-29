import Link from "next/link";
import { Pin, Waypoints } from "lucide-react";
import { ByMonth, DayOf } from "@/components/mind/by-month";
import { Row } from "@/components/ui/rows";
import { dateTitle, isValidDateString, shortDate, type DateString } from "@/lib/dates";
import { plainLines } from "@/lib/notes";
import type { NoteListItem } from "@/lib/queries/notes";

/** `day` is the date on it, or the day it last changed where you are. */
export type ListedNote = NoteListItem & { day: DateString };
const links = (n: number) => `${n} link${n === 1 ? "" : "s"}`;

/** The first thoughts of a note: whole ones, until there is enough to know it by. So a short note makes a short card. */
function opening(note: NoteListItem): string[] {
  const lines = plainLines(note.start);
  let length = 0;
  const enough = lines.findIndex((line) => (length += line.length) >= 80);
  return enough < 0 ? lines : lines.slice(0, enough + 1);
}

/** The one note the page is about: what you pinned, or the last thing you wrote. */
export function LeadNote({ note, today }: { note: ListedNote; today: DateString }) {
  return (
    <Link href={`/notes/${note.id}`} className="cut-card press block bg-mind/20 p-5">
      <span className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-text-secondary">{note.pinned ? <><Pin className="size-3.5 text-mind" aria-hidden />Pinned</> : `Last written, ${shortDate(note.day, { relativeTo: today })}`}</span>
      <span className="mt-1 block font-display text-2xl leading-7 font-bold text-balance break-words">{dateTitle(note.title)}</span>
      <span className="mt-2 line-clamp-4 text-[0.9375rem] leading-6 break-words text-text-secondary">{plainLines(note.start).join(" ")}</span>
      {note.tags.length || note.linkCount ? <span className="mt-3 block text-[0.8125rem] text-text-secondary">{note.tags.length ? note.tags.map((tag) => `#${tag}`).join(" ") : links(note.linkCount)}</span> : null}
    </Link>
  );
}

const LATEST = 4;

/** By date, each with the first line of what was written. */
export function JournalRows({ entries, today }: { entries: ListedNote[]; today: DateString }) {
  const sorted = [...entries].sort((a, b) => b.day.localeCompare(a.day)).map((entry) => ({ ...entry, date: entry.day }));
  const list = (rows: typeof sorted) => (
    <ByMonth rows={rows} today={today}>
      {(entry) => {
        const lines = plainLines(entry.start), named = !isValidDateString(entry.title);
        const [first = "Nothing written yet", next] = named ? [entry.title, ...lines] : lines;
        return <Row key={entry.id} href={`/notes/${entry.id}`} lead={<DayOf date={entry.date} />} title={first} detail={entry.mood ? `Mood ${entry.mood} of 5` : next} />;
      }}
    </ByMonth>
  );
  return (
    <>
      {list(sorted.slice(0, LATEST))}
      {sorted.length > LATEST ? <details><summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">{sorted.length - LATEST} earlier</summary>{list(sorted.slice(LATEST))}</details> : null}
    </>
  );
}

/** Two columns, each card as tall as what's in it. */
export function NoteCards({ notes, today }: { notes: ListedNote[]; today: DateString }) {
  return (
    <ul className="columns-2 gap-3 sm:columns-3">
      {notes.map((note) => (
        <li key={note.id} className="mb-3 break-inside-avoid">
          <Link href={`/notes/${note.id}`} className="press block rounded-card bg-surface-2 p-3.5">
            <span className="line-clamp-3 font-display text-base leading-5 font-bold break-words">{note.pinned ? <Pin className="mr-1 inline size-3.5 text-mind" aria-label="Pinned" /> : null}{dateTitle(note.title)}</span>
            <span className="mt-1.5 line-clamp-6 text-[0.8125rem] leading-[1.45] break-words text-text-secondary">{opening(note).map((line, i) => <span key={i} className="block">{line}</span>)}</span>
            {note.tags.length ? <span className="mt-2 block text-xs break-words text-mind">{note.tags.map((tag) => `#${tag}`).join(" ")}</span> : null}
            <span className="mt-2 flex items-center justify-between gap-2 text-xs text-text-muted">
              <time dateTime={note.day}>{shortDate(note.day, { relativeTo: today })}</time>
              {note.linkCount ? <span data-numeric role="img" aria-label={links(note.linkCount)} className="flex items-center gap-1"><Waypoints className="size-3.5" aria-hidden />{note.linkCount}</span> : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
