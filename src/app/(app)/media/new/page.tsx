import { AddMedia } from "@/components/media/media-list";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Add media" };

export default async function Page() {
  await requireUser();
  return (
    <div>
      <ModuleHeader module="media" title="Add media" back={{ href: "/media", label: "Media" }} />
      <AddMedia />
    </div>
  );
}
