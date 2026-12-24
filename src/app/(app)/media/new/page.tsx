import { AddMedia } from "@/components/media/media-list";
import { ModuleHeader } from "@/components/module-scaffold";
import { anilistOn } from "@/lib/anilist";
import { requireUser } from "@/lib/auth";
import { getOwnedAnilistIds } from "@/lib/queries/media";

export const metadata = { title: "Add media" };

export default async function Page() {
  const user = await requireUser();
  const owned = await getOwnedAnilistIds(user.id);
  return (
    <div>
      <ModuleHeader module="media" title="Add media" back={{ href: "/media", label: "Media" }} />
      <AddMedia owned={owned} anilist={anilistOn()} />
    </div>
  );
}
