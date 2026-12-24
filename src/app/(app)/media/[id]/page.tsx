import { notFound } from "next/navigation";
import { EditMedia, type MediaRow } from "@/components/media/media-list";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getMediaItem } from "@/lib/queries/media";

export const metadata = { title: "Media" };

export default async function MediaItemPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const item = await getMediaItem(user.id, id);
  if (!item) notFound();
  return (
    <div>
      <ModuleHeader module="media" title={item.title} back={{ href: `/media?status=${item.status}`, label: "Media" }} />
      {/* eslint-disable-next-line @next/next/no-img-element -- private, stored on this device */}
      {item.coverFileId ? <img src={`/api/files/${item.coverFileId}`} alt="" className="mt-4 w-28 rounded-lg" /> : null}
      <EditMedia item={item as MediaRow} />
    </div>
  );
}
