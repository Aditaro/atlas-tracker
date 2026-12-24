import { desc, eq } from "drizzle-orm";
import { AddIdea, IdeaItem } from "@/components/mind/mind-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { ideas } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { IDEA_STATUSES } from "@/lib/mind-shared";

export const metadata = { title: "Ideas" };

export default async function IdeasPage() {
  const user = await requireUser();
  const rows = await db.select().from(ideas).where(eq(ideas.userId, user.id)).orderBy(desc(ideas.updatedAt));
  return (
    <div>
      <ModuleHeader module="ideas" />
      <p className="mt-1 text-sm text-text-muted">Get it out of your head. Move it along when it changes: raw, exploring, shelved, built.</p>
      <Card className="mt-4"><AddIdea /></Card>
      {IDEA_STATUSES.map((status) => {
        const items = rows.filter((r) => r.status === status);
        return items.length ? (
          <section key={status} className="mt-4">
            <h2 className="mb-1 text-xs font-medium text-text-muted">{status} · {items.length}</h2>
            <Card className="p-0"><ul className="divide-y divide-border">{items.map((i) => <IdeaItem key={i.id} idea={i} />)}</ul></Card>
          </section>
        ) : null;
      })}
    </div>
  );
}
