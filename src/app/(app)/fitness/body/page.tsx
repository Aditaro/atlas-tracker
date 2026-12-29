import { ModuleHeader } from "@/components/module-scaffold";
import { MuscleMap } from "@/components/fitness/muscle-map";
import { EmptyState } from "@/components/ui/card";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { getMuscleReadings } from "@/lib/queries/fitness";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Muscle map" };

export default async function BodyPage() {
  const user = await requireUser();
  const readings = await getMuscleReadings(user.id, userToday(user.timezone));

  return (
    <div>
      <ModuleHeader
        module="fitness"
        title="Muscle map"
        back={{ href: "/fitness", label: "Fitness" }}
      />

      {readings.sessions === 0 ? (
        // The months come from the window the query really used, so the two can't drift apart.
        <EmptyState icon={MODULES.fitness.icon} family="body" message={`No workouts in the last ${Math.round(readings.windowDays / 30)} months, so there is nothing to colour in yet.`} />
      ) : (
        <div className="mt-4">
          <MuscleMap readings={readings} />
        </div>
      )}
    </div>
  );
}
