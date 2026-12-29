import Link from "next/link";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { dateTitle } from "@/lib/dates";
import { getNoteGraph } from "@/lib/queries/notes";

export const metadata = { title: "Link graph" };
const MAX_NODES = 60;

/** Notes that link to or are linked from another note, on a circle. Plain SVG: no layout library for a few dozen nodes. */
export default async function GraphPage() {
  const user = await requireUser();
  const { edges, titles } = await getNoteGraph(user.id);
  const degree = new Map<string, number>();
  for (const e of edges) { degree.set(e.from, (degree.get(e.from) ?? 0) + 1); degree.set(e.to!, (degree.get(e.to!) ?? 0) + 1); }
  const ids = [...degree.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_NODES).map(([id]) => id);
  const nodes = ids.filter((id) => titles.has(id)).map((id, i, all) => {
    const turn = (360 * i) / all.length - 90, a = (turn * Math.PI) / 180, left = turn > 90;
    return { id, title: dateTitle(titles.get(id)!), links: degree.get(id)!, left, spin: left ? turn - 180 : turn, x: 50 + 26 * Math.cos(a), y: 50 + 26 * Math.sin(a) };
  });
  const at = new Map(nodes.map((n) => [n.id, n]));
  const lines = edges.flatMap((e) => { const from = at.get(e.from), to = at.get(e.to!); return from && to ? [{ from, to }] : []; });
  return (
    <div>
      <ModuleHeader module="notes" title="Link graph" back={{ href: "/notes", label: "Notes" }} />
      <p className="mt-1 text-sm text-text-muted">Notes joined by [[wikilinks]]; the most connected {MAX_NODES} are shown.</p>
      {nodes.length === 0 ? <Card className="mt-4"><p className="py-6 text-center text-sm text-text-muted">No linked notes yet. Write [[Another note&apos;s title]] inside a note.</p></Card> : (
        <>
          <Card className="mt-4 p-2">
            <svg viewBox="-4 -4 108 108" className="mx-auto w-full max-w-xl" role="img" aria-label={`Graph of ${nodes.length} linked notes`}>
              {lines.map(({ from, to }, i) => <line key={i} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="currentColor" strokeWidth="0.25" className="text-text-muted" />)}
              {/* Names run outwards like spokes, so they never cover each other. */}
              {nodes.map((n) => (
                <Link key={n.id} href={`/notes/${n.id}`}>
                  <circle cx={n.x} cy={n.y} r={1.2 + Math.min(2.5, n.links * 0.4)} className="fill-accent" />
                  <text transform={`translate(${n.x} ${n.y}) rotate(${n.spin})`} x={n.left ? -4.4 : 4.4} dy="0.85" fontSize="2.4" textAnchor={n.left ? "end" : "start"} className="fill-current text-text">{n.title.slice(0, 18)}</text>
                </Link>
              ))}
            </svg>
          </Card>
          <Card className="mt-3 p-0"><ul className="divide-y divide-border text-sm">{nodes.map((n) => <li key={n.id}><Link href={`/notes/${n.id}`} className="flex justify-between px-4 py-3 hover:bg-surface-2"><span>{n.title}</span><span className="text-text-muted">{n.links} link{n.links === 1 ? "" : "s"}</span></Link></li>)}</ul></Card>
        </>
      )}
    </div>
  );
}
