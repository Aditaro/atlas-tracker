import { notFound } from "next/navigation";
import { ArchiveFoodButton } from "@/components/food/archive-food-button";
import { FoodForm } from "@/components/food/food-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { getFood } from "@/lib/queries/nutrition";

export default async function EditFoodPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();

  const food = await getFood(user.id, id);

  if (!food) notFound();

  return (
    <div>
      <ModuleHeader
        module="food"
        title={food.name}
        back={{ href: "/food/foods", label: "My foods" }}
      />
      {/* Correcting a food fixes every day it ever appeared in — totals are
          computed from the food, never copied onto the entry. */}
      <FoodForm
        returnTo={food.archived ? "/food/foods?archived=1" : "/food/foods"}
        initial={{
          id: food.id,
          name: food.name,
          brand: food.brand,
          servingSize: food.servingSize,
          servingUnit: food.servingUnit,
          kcal: food.kcal,
          proteinG: food.proteinG,
          carbsG: food.carbsG,
          fatG: food.fatG,
          fibreG: food.fibreG,
          sugarG: food.sugarG,
          notes: food.notes,
        }}
      />
      <div className="mt-4">
        <ArchiveFoodButton foodId={food.id} name={food.name} archived={food.archived} />
      </div>
    </div>
  );
}
