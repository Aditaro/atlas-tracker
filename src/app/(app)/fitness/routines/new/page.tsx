import { RoutineForm } from "@/components/fitness/routine-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "New routine" };

export default async function NewRoutinePage() {
  await requireUser();
  return (
    <div>
      <ModuleHeader module="fitness" title="New routine" back={{ href: "/fitness", label: "Fitness" }} />
      <RoutineForm />
    </div>
  );
}
