import { DailyPhotos } from "@/components/media-files/photo-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { sameSet, setName } from "@/lib/photo-sets";
import { getDailyPhotos } from "@/lib/queries/media-files";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Daily photo" };

export default async function PhotosPage({ searchParams }: { searchParams: Promise<{ series?: string | string[] }> }) {
  const user = await requireUser();
  const { series } = await searchParams;
  const photos = await getDailyPhotos(user.id);
  // Named as the set spells it, however the address does.
  const open = typeof series === "string" && series ? setName(photos.find((p) => !p.candid && sameSet(p.series, series))?.series ?? series) : undefined;
  return (
    <div>
      {open ? <ModuleHeader title={open} back={{ href: "/photos", label: "Daily photo" }} /> : <ModuleHeader module="photos" />}
      <DailyPhotos key={open} today={userToday(user.timezone)} photos={photos} open={open} />
    </div>
  );
}
