import { redirect } from "next/navigation";
import { ImportAnilist } from "@/components/media/media-list";
import { ModuleHeader } from "@/components/module-scaffold";
import { anilistOn } from "@/lib/anilist";
import { requireUser } from "@/lib/auth";
import { getOwnedAnilistIds } from "@/lib/queries/media";

export const metadata = { title: "Import from AniList" };

export default async function Page() {
  const user = await requireUser();
  if (!anilistOn()) redirect("/media/new");
  const owned = await getOwnedAnilistIds(user.id);
  return (
    <div>
      <ModuleHeader module="media" title="Import from AniList" back={{ href: "/media", label: "Media" }} />
      <ImportAnilist owned={owned} />
    </div>
  );
}
