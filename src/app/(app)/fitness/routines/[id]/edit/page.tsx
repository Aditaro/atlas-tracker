import { notFound } from "next/navigation";
import { RoutineEditor } from "@/components/fitness/routine-editor";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { getRoutinePlan } from "@/lib/queries/fitness";

export default async function EditRoutinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const routine = await getRoutinePlan(user.id, id);

  if (!routine) notFound();

  return (
    <div>
      <ModuleHeader
        module="fitness"
        title={routine.name}
        back={{ href: "/fitness/routines", label: "Routines" }}
      />
      <RoutineEditor initial={routine} />
    </div>
  );
}
