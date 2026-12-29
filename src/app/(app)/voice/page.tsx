import Link from "next/link";
import { Mic } from "lucide-react";
import { Recorder, VoiceItem } from "@/components/media-files/voice-forms";
import { ByMonth } from "@/components/mind/by-month";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { chip } from "@/components/ui/chip";
import { requireUser } from "@/lib/auth";
import { getVoiceNotes } from "@/lib/queries/media-files";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Voice notes" };

export default async function VoicePage({ searchParams }: { searchParams: Promise<{ tag?: string }> }) {
  const user = await requireUser();
  const { tag } = await searchParams;
  const today = userToday(user.timezone);
  const all = await getVoiceNotes(user.id);
  const tags = [...new Set(all.flatMap((n) => n.tags))].sort();
  const shown = tag ? all.filter((n) => n.tags.includes(tag)) : all;
  return (
    <div>
      <ModuleHeader module="voice" />
      <Card className="cut-card mt-3 bg-mind/20 p-5"><Recorder today={today} /></Card>
      {tags.length ? (
        <nav className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4" aria-label="Tags">
          <Link href="/voice" className={`${chip(!tag)} shrink-0`}>All</Link>
          {tags.map((t) => <Link key={t} href={`/voice?tag=${encodeURIComponent(t)}`} className={`${chip(tag === t)} shrink-0`}>#{t}</Link>)}
        </nav>
      ) : null}
      {shown.length ? (
        <div className="panels mt-4"><section>
          <CardHeader title={tag ? `Tagged #${tag}` : "Recordings"} />
          <ByMonth rows={shown} today={today}>{(n) => <VoiceItem key={n.id} note={n} />}</ByMonth>
        </section></div>
      ) : <EmptyState icon={Mic} family="mind" message={tag ? "Nothing with that tag." : "No recordings yet. Say it out loud, label it, keep it."} action={tag ? <Link href="/voice" className={chip(false)}>Show everything</Link> : undefined} />}
    </div>
  );
}
