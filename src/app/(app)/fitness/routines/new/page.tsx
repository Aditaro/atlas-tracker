import { ModuleHeader } from "@/components/module-scaffold";
import { NewRoutine } from "@/components/fitness/new-routine";

export const metadata = { title: "New routine" };

export default function NewRoutinePage() {
  return (
    <div>
      <ModuleHeader
        module="fitness"
        title="New routine"
        back={{ href: "/fitness/routines", label: "Routines" }}
      />
      <NewRoutine />
    </div>
  );
}
