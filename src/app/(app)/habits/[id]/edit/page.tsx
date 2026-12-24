import { notFound } from "next/navigation";
import { HabitForm } from "@/components/habits/habit-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { getHabit } from "@/lib/queries/habits";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Edit habit" };

export default async function EditHabitPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const habit = await getHabit(user.id, id, userToday(user.timezone));

  if (!habit) notFound();

  return (
    <div>
      <ModuleHeader
        module="habits"
        title="Edit habit"
        back={{ href: `/habits/${habit.id}`, label: habit.name }}
      />
      <HabitForm
        initial={{
          id: habit.id,
          name: habit.name,
          description: habit.description,
          kind: habit.kind,
          breakMode: habit.breakMode ?? "quit",
          dailyCap: habit.dailyCap ?? 3,
          schedule: habit.schedule,
          unit: habit.unit,
          targetValue: habit.targetValue,
          difficulty: habit.difficulty,
          area: habit.area,
        }}
      />
    </div>
  );
}
