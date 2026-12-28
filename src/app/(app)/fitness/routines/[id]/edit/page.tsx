import { notFound } from "next/navigation";
import { RoutineForm } from "@/components/fitness/routine-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { requireUser } from "@/lib/auth";
import { getRoutineTexts } from "@/lib/queries/workout-notes";

export const metadata = { title: "Edit routine" };

export default async function EditRoutinePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const routine = (await getRoutineTexts(user.id)).find((r) => r.id === id);
  if (!routine) notFound();
  return (
    <div>
      <ModuleHeader module="fitness" title={routine.name} back={{ href: "/fitness", label: "Fitness" }} />
      <RoutineForm routine={routine} />
      <div className="mt-4"><ActButton url={`/api/fitness/routines/${id}`} method="DELETE" ask={`Remove “${routine.name}”? Workouts you did with it stay.`} goTo="/fitness">Remove routine</ActButton></div>
    </div>
  );
}
