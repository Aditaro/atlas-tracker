import Link from "next/link";
import { AddIdea, IdeaItem } from "@/components/mind/mind-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { IDEA_STATUSES } from "@/lib/mind-shared";
import { getIdeas } from "@/lib/queries/mind";
import { getStored } from "@/lib/queries/storage";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Ideas" };

export default async function IdeasPage({ searchParams }: { searchParams: Promise<{ stored?: string | string[] }> }) {
  const user = await requireUser();
  const storedOnly = (await searchParams).stored === "1";
  const today = userToday(user.timezone);
  const [rows, stored] = await Promise.all([
    getIdeas(user.id),
    getStored(user.id, user.timezone, today, "ideas"),
  ]);
  const storedIds = new Set(stored.map((row) => row.id));
  const visible = rows.filter((idea) => storedIds.has(idea.id) === storedOnly);
  return (
    <div>
      <ModuleHeader module="ideas" />
      <p className="mt-1 text-sm text-text-muted">Get it out of your head. Move it along when it changes: raw, exploring, shelved, built.</p>
      {storedOnly ? <Link href="/ideas" className="mt-1 inline-flex min-h-11 items-center text-sm text-accent hover:underline">Back to ideas</Link> : null}
      {storedOnly ? null : <Card className="mt-4"><AddIdea /></Card>}
      {IDEA_STATUSES.map((status) => {
        const items = visible.filter((r) => r.status === status);
        return items.length ? (
          <section key={status} className="mt-4">
            <h2 className="mb-1 text-xs font-medium text-text-muted">{status} · {items.length}</h2>
            <Card className="p-0"><ul className="divide-y divide-border">{items.map((i) => <IdeaItem key={i.id} idea={i} />)}</ul></Card>
          </section>
        ) : null;
      })}
      {!storedOnly && stored.length > 0 ? <Link href="/storage?kind=ideas" className="mt-3 inline-flex min-h-11 items-center text-xs text-text-muted hover:text-text">{stored.length} older {stored.length === 1 ? "one" : "ones"} in storage</Link> : null}
    </div>
  );
}
