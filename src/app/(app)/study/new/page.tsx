import { ModuleHeader } from "@/components/module-scaffold";
import { StartStudySession } from "@/components/study/start-session";
import { requireUser } from "@/lib/auth";
import { getActiveStudySession, getStudyPresets } from "@/lib/queries/study";
import { redirect } from "next/navigation";

export const metadata = { title: "Start study session" };
export default async function NewStudySessionPage() {
  const user = await requireUser();
  const [active, presets] = await Promise.all([getActiveStudySession(user.id), getStudyPresets(user.id)]);
  if (active) redirect(`/study/${active.id}`);
  return <div><ModuleHeader module="study" title="Start study" back={{ href: "/study", label: "Study" }} /><StartStudySession presets={presets} /></div>;
}
