import { notFound } from "next/navigation";
import { RecipeForm } from "@/components/food/recipe-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { getRecipe } from "@/lib/queries/recipes";

export const metadata = { title: "Edit recipe" };

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const recipe = await getRecipe(user.id, id);
  if (!recipe) notFound();

  return (
    <div>
      <ModuleHeader module="food" title="Edit recipe" back={{ href: `/food/recipes/${id}`, label: recipe.name }} />
      <RecipeForm recipe={recipe} />
    </div>
  );
}
