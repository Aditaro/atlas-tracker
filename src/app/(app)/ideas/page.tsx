import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { AddIdea, IdeaCard, IdeaFolder, StatusCount } from "@/components/mind/ideas-ui";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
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
    <ul className={`space-y-2.5 ${storedOnly ? "[&>li]:bg-surface-2" : ""}`}>
      {items.map(({ id, title, body, status, createdAt, updatedAt }) => <IdeaCard key={id} idea={{ id, title, body, status }} when={editedLabel(createdAt, updatedAt, user.timezone, today)} at={updatedAt.toISOString()} />)}
    </ul>
  );
  const storageLink = (count: number) => count ? <Link href="/storage?kind=ideas" className="mt-3 inline-flex min-h-11 items-center text-[0.8125rem] text-text-muted hover:text-text">{count} older {count === 1 ? "one" : "ones"} in storage</Link> : null;

  if (storedOnly) {
    return (
      <div className="panels space-y-4">
        <ModuleHeader module="ideas" back={{ href: "/ideas", label: "ideas" }} title="Older ideas" />
        {folders.map(({ status, items }) => items.length ? (
          <section key={status} aria-label={IDEA_FOLDERS[status].label}>
            <CardHeader title={IDEA_FOLDERS[status].label} action={<span data-numeric className="text-[0.9375rem] text-text-muted">{items.length}</span>} />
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
        <section aria-labelledby={open.status} className={`folder-in mt-2 rounded-card bg-mind/20 p-3 ${open.growsFrom}`}>
          <h2 id={open.status} className="px-1 pt-1 pb-3"><StatusCount status={open.status} count={open.items.length} /></h2>
          {open.items.length ? cards(open.items) : <EmptyState icon={Lightbulb} family="mind" message={open.empty} />}
        </section>
        {storageLink(open.older)}
      </div>
    );
  }

  return (
    <div>
      <ModuleHeader module="ideas" />
      <Card className="cut-card mt-3 bg-mind/20 p-5"><AddIdea /></Card>
      {rows.length ? <ul aria-label="Folders" className="mt-7 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
        {folders.map(({ status, items, empty }) => <li key={status}><IdeaFolder status={status} count={items.length} peek={items.slice(0, 4).map(({ id, title }) => ({ id, title }))} empty={empty} /></li>)}
      </ul> : <div className="mt-4"><EmptyState icon={Lightbulb} family="mind" message="Half a thought is enough. Write it above; you can sort it later." /></div>}
      {storageLink(stored.length)}
    </div>
  );
}
