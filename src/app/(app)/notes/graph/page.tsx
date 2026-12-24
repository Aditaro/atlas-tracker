import Link from "next/link";
import { and, eq, isNotNull } from "drizzle-orm";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { noteLinks, notes } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Link graph" };
const MAX_NODES = 60;

/** Notes that link to or are linked from another note, on a circle. Plain SVG: no layout library for a few dozen nodes. */
export default async function GraphPage() {
  const user = await requireUser();
  const edges = await db.select({ from: noteLinks.sourceNoteId, to: noteLinks.targetNoteId }).from(noteLinks)
    .innerJoin(notes, eq(notes.id, noteLinks.sourceNoteId)).where(and(eq(notes.userId, user.id), eq(notes.archived, false), isNotNull(noteLinks.targetNoteId)));
  const degree = new Map<string, number>();
  for (const e of edges) { degree.set(e.from, (degree.get(e.from) ?? 0) + 1); degree.set(e.to!, (degree.get(e.to!) ?? 0) + 1); }
  const ids = [...degree.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_NODES).map(([id]) => id);
  const titles = new Map((await db.select({ id: notes.id, title: notes.title }).from(notes).where(and(eq(notes.userId, user.id), eq(notes.archived, false)))).map((n) => [n.id, n.title]));
  const nodes = ids.filter((id) => titles.has(id));
  const pos = new Map(nodes.map((id, i) => [id, { x: 50 + 40 * Math.cos((2 * Math.PI * i) / nodes.length - Math.PI / 2), y: 50 + 40 * Math.sin((2 * Math.PI * i) / nodes.length - Math.PI / 2) }]));
  const lines = edges.filter((e) => pos.has(e.from) && pos.has(e.to!));
  return (
    <div>
      <ModuleHeader module="notes" title="Link graph" back={{ href: "/notes", label: "Notes" }} />
      <p className="mt-1 text-sm text-text-muted">Notes joined by [[wikilinks]]; the most connected {MAX_NODES} are shown.</p>
      {nodes.length === 0 ? <Card className="mt-4"><p className="py-6 text-center text-sm text-text-muted">No linked notes yet. Write [[Another note&apos;s title]] inside a note.</p></Card> : (
        <>
          <Card className="mt-4 p-2">
            <svg viewBox="0 0 100 100" className="mx-auto w-full max-w-xl" role="img" aria-label={`Graph of ${nodes.length} linked notes`}>
              {lines.map((e, i) => <line key={i} x1={pos.get(e.from)!.x} y1={pos.get(e.from)!.y} x2={pos.get(e.to!)!.x} y2={pos.get(e.to!)!.y} stroke="currentColor" strokeWidth="0.25" className="text-text-muted" />)}
              {nodes.map((id) => (
                <Link key={id} href={`/notes/${id}`}>
                  <circle cx={pos.get(id)!.x} cy={pos.get(id)!.y} r={1.2 + Math.min(2.5, (degree.get(id) ?? 1) * 0.4)} className="fill-accent" />
                  <text x={pos.get(id)!.x} y={pos.get(id)!.y - 3.2} fontSize="2.4" textAnchor="middle" className="fill-current text-text">{(titles.get(id) ?? "").slice(0, 18)}</text>
                </Link>
              ))}
            </svg>
          </Card>
          <Card className="mt-3 p-0"><ul className="divide-y divide-border text-sm">{nodes.map((id) => <li key={id}><Link href={`/notes/${id}`} className="flex justify-between px-4 py-2 hover:bg-surface-2"><span>{titles.get(id)}</span><span className="text-text-muted">{degree.get(id)} link{degree.get(id) === 1 ? "" : "s"}</span></Link></li>)}</ul></Card>
        </>
      )}
    </div>
  );
}
