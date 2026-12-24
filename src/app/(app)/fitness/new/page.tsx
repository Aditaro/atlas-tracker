import Link from "next/link";
import { WorkoutNoteForm } from "@/components/fitness/workout-note-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { getWorkoutTags } from "@/lib/queries/fitness";
import { userToday } from "@/lib/queries/today";
import { getRoutineTexts } from "@/lib/queries/workout-notes";

export const metadata = { title: "Log a workout" };

export default async function NewWorkoutPage({ searchParams }: { searchParams: Promise<{ routine?: string | string[] }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [routines, tags] = await Promise.all([getRoutineTexts(user.id), getWorkoutTags(user.id)]);
  const { routine } = await searchParams, start = routines.find((r) => r.id === routine);
  return (
    <div>
      <ModuleHeader module="fitness" title="Log a workout" back={{ href: "/fitness", label: "Fitness" }} />
      <WorkoutNoteForm initial={{ name: start?.name ?? "", notes: start?.text ?? "", date: today, effort: null, tags: "", routineId: start?.id ?? null }} routines={routines} knownTags={tags.slice(0, 8)} today={today} />
      <p className="mt-6 text-sm text-text-muted">Using Hevy or Strong? <Link href="/fitness/import" className="text-accent underline underline-offset-2">Import your workouts</Link></p>
    </div>
  );
}
