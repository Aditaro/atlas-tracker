import { HabitForm } from "@/components/habits/habit-form";
import { ModuleHeader } from "@/components/module-scaffold";

export const metadata = { title: "New habit" };

export default async function NewHabitPage({
  searchParams,
}: {
  searchParams: Promise<{ example?: string | string[] }>;
}) {
  const { example } = await searchParams;
  return (
    <div>
      <ModuleHeader
        module="habits"
        title="New habit"
        back={{ href: "/habits", label: "Habits" }}
      />
      <HabitForm example={typeof example === "string" ? example : undefined} />
    </div>
  );
}
