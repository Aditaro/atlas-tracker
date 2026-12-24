import Link from "next/link";
import { and, desc, eq, getTableColumns } from "drizzle-orm";
import { Recorder, VoiceItem } from "@/components/media-files/voice-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { notes, voiceNotes } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Voice notes" };

export default async function VoicePage({ searchParams }: { searchParams: Promise<{ tag?: string }> }) {
  const user = await requireUser();
  const { tag } = await searchParams;
  const all = await db.select({ ...getTableColumns(voiceNotes), promotedNoteId: notes.id }).from(voiceNotes)
    .leftJoin(notes, and(eq(notes.id, voiceNotes.promotedNoteId), eq(notes.archived, false))) // a deleted entry no longer counts
    .where(eq(voiceNotes.userId, user.id)).orderBy(desc(voiceNotes.createdAt));
  const tags = [...new Set(all.flatMap((n) => n.tags))].sort();
  const shown = tag ? all.filter((n) => n.tags.includes(tag)) : all;
  return (
    <div>
      <ModuleHeader module="voice" />
      <p className="mt-1 text-sm text-text-muted">Say it out loud, label it, keep it. Nothing is transcribed, and you can turn a recording into an idea yourself.</p>
      <Card className="mt-4"><Recorder today={userToday(user.timezone)} /></Card>
      {tags.length ? (
        <nav className="mt-4 flex flex-wrap gap-2 text-sm" aria-label="Tags">
          <Link href="/voice" className={`rounded-full border inline-flex min-h-11 items-center px-3.5 ${!tag ? "border-accent text-accent" : "border-border"}`}>All</Link>
          {tags.map((t) => <Link key={t} href={`/voice?tag=${encodeURIComponent(t)}`} className={`rounded-full border inline-flex min-h-11 items-center px-3.5 ${tag === t ? "border-accent text-accent" : "border-border"}`}>#{t}</Link>)}
        </nav>
      ) : null}
      {shown.length ? <Card className="mt-4 p-0"><ul className="divide-y divide-border">{shown.map((n) => <VoiceItem key={n.id} note={n} />)}</ul></Card> : <p className="py-8 text-center text-sm text-text-muted">No recordings yet.</p>}
    </div>
  );
}
