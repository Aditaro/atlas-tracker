import { and, eq, isNotNull } from "drizzle-orm";
import { ImportAnilist } from "@/components/media/media-list";
import { ModuleHeader } from "@/components/module-scaffold";
import { db } from "@/db";
import { mediaItems } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Import from AniList" };

export default async function Page() {
  const user = await requireUser();
  const rows = await db.select({ id: mediaItems.anilistId }).from(mediaItems).where(and(eq(mediaItems.userId, user.id), isNotNull(mediaItems.anilistId)));
  return (
    <div>
      <ModuleHeader module="media" title="Import from AniList" back={{ href: "/media", label: "Media" }} />
      <ImportAnilist owned={rows.map((r) => r.id!)} />
    </div>
  );
}
