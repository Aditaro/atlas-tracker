import { notFound } from "next/navigation";
import { WorkoutNoteForm } from "@/components/fitness/workout-note-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getWorkoutNote, getWorkoutTags } from "@/lib/queries/fitness";
import { userToday } from "@/lib/queries/today";
import { getRoutineTexts } from "@/lib/queries/workout-notes";

export const metadata = { title: "Edit workout" };

export default async function EditWorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [workout, routines, tags] = await Promise.all([getWorkoutNote(user.id, id), getRoutineTexts(user.id), getWorkoutTags(user.id)]);
  if (!workout) notFound();
  return (
    <div>
      <ModuleHeader module="fitness" title="Edit workout" back={{ href: `/fitness/${id}`, label: "Workout" }} />
      <WorkoutNoteForm id={id} logged={workout.logged} initial={{ name: workout.name ?? "", notes: workout.notes ?? "", date: workout.date, effort: workout.effort, tags: workout.tags.join(", "), routineId: workout.routineId }} routines={routines} knownTags={tags.slice(0, 8)} today={userToday(user.timezone)} />
    </div>
  );
}
