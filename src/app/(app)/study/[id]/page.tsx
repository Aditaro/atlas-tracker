import { notFound, redirect } from "next/navigation";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActiveStudyTimer } from "@/components/study/active-study-timer";
import { requireUser } from "@/lib/auth";
import { getActiveStudySession } from "@/lib/queries/study";

export const metadata = { title: "Study session" };
export default async function StudySessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(); const { id } = await params; const active = await getActiveStudySession(user.id);
  if (!active) redirect("/study"); if (active.id !== id) notFound();
  return <div><ModuleHeader module="study" title="Focus" back={{ href: "/study", label: "Study" }} /><ActiveStudyTimer session={active} /></div>;
}
