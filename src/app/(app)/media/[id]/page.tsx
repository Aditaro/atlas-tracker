import { notFound } from "next/navigation";
import { Star } from "lucide-react";
import { Cover } from "@/components/media/cover";
import { EditMedia, type MediaRow } from "@/components/media/media-list";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { KIND_ONE, progressText, STATUS_LABEL } from "@/lib/media-shared";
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
      <div className="mt-3 flex items-end gap-4">
        <Cover src={item.coverFileId && `/api/files/${item.coverFileId}`} title={item.title} className="w-32 shrink-0" />
        <div className="min-w-0 pb-1">
          <p className="text-[0.8125rem] text-text-muted">{KIND_ONE[item.kind]}, {STATUS_LABEL[item.status].toLowerCase()}</p>
          <p data-numeric className="mt-1 font-display text-2xl leading-tight font-bold break-words">{progressText(item) ?? "Not started"}</p>
          {item.rating ? <p data-numeric className="mt-1 flex items-center gap-1 text-[0.9375rem]"><Star className="size-4 fill-current text-life" aria-label="Your score" />{item.rating} of 10</p> : null}
        </div>
      </div>
      <EditMedia item={item as MediaRow} />
    </div>
  );
}
