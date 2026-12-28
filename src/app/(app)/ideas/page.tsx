import Link from "next/link";
import { AddIdea, IdeaCard, IdeaFolder, StatusCount } from "@/components/mind/ideas-ui";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { editedLabel, IDEA_FOLDERS, IDEA_STATUSES } from "@/lib/mind-shared";
import { getIdeas } from "@/lib/queries/mind";
import { getStored } from "@/lib/queries/storage";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Ideas" };

/** Where an opened folder grows from: its own place in the grid, two across on a phone and four on a laptop. */
const GROWS_FROM = [
  "origin-[25%_28rem] sm:origin-[12%_28rem]",
  "origin-[75%_28rem] sm:origin-[38%_28rem]",
  "origin-[25%_42rem] sm:origin-[62%_28rem]",
  "origin-[75%_42rem] sm:origin-[88%_28rem]",
];

export default async function IdeasPage({ searchParams }: { searchParams: Promise<{ stored?: string | string[]; status?: string | string[] }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const storedOnly = params.stored === "1";
  const today = userToday(user.timezone);
  const [rows, stored] = await Promise.all([
    getIdeas(user.id),
    getStored(user.id, user.timezone, today, "ideas"),
  ]);
  const storedIds = new Set(stored.map((row) => row.id));
  const folders = IDEA_STATUSES.map((status, i) => {
    const all = rows.filter((idea) => idea.status === status);
    const items = all.filter((idea) => storedIds.has(idea.id) === storedOnly);
    const older = storedOnly ? 0 : all.length - items.length;
    return { status, items, older, empty: older ? "The older ones are in storage." : IDEA_FOLDERS[status].empty, growsFrom: GROWS_FROM[i] };
  });
  const cards = (items: typeof rows) => (
    <ul className="space-y-2">
      {items.map(({ id, title, body, status, createdAt, updatedAt }) => <IdeaCard key={id} idea={{ id, title, body, status }} when={editedLabel(createdAt, updatedAt, user.timezone, today)} at={updatedAt.toISOString()} />)}
    </ul>
  );
  const storageLink = (count: number) => count ? <Link href="/storage?kind=ideas" className="mt-3 inline-flex min-h-11 items-center text-xs text-text-muted hover:text-text">{count} older {count === 1 ? "one" : "ones"} in storage</Link> : null;

  if (storedOnly) {
    return (
      <div>
        <ModuleHeader module="ideas" back={{ href: "/ideas", label: "ideas" }} title="Older ideas" />
        {folders.map(({ status, items }) => items.length ? (
          <section key={status} aria-labelledby={status} className="mt-4">
            <h2 id={status} className="mb-2"><StatusCount status={status} count={items.length} /></h2>
            {cards(items)}
          </section>
        ) : null)}
      </div>
    );
  }

  const open = folders.find((folder) => folder.status === params.status);
  if (open) {
    return (
      <div>
        <ModuleHeader module="ideas" back={{ href: "/ideas", label: "all folders" }} />
        <section aria-labelledby={open.status} className={`folder-in mt-2 rounded-3xl bg-mind/15 p-2.5 ${open.growsFrom}`}>
          <h2 id={open.status} className="pt-1 pb-3 text-center"><StatusCount status={open.status} count={open.items.length} /></h2>
          {open.items.length ? cards(open.items) : <p className="px-4 pt-6 pb-10 text-center text-sm text-pretty text-text-secondary">{open.empty}</p>}
        </section>
        {storageLink(open.older)}
      </div>
    );
  }

  return (
    <div>
      <ModuleHeader module="ideas" />
      <p className="mt-1 text-sm text-text-muted">Get it out of your head. Move it along when it changes.</p>
      <Card className="mt-4"><AddIdea /></Card>
      <ul aria-label="Folders" className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {folders.map(({ status, items, empty }) => <li key={status}><IdeaFolder status={status} count={items.length} peek={items.slice(0, 4).map(({ id, title }) => ({ id, title }))} empty={empty} /></li>)}
      </ul>
      {storageLink(stored.length)}
    </div>
  );
}
