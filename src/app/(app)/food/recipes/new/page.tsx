import { ModuleHeader } from "@/components/module-scaffold";
import { RecipeForm } from "@/components/food/recipe-form";

export const metadata = { title: "Add a recipe" };

export default function NewRecipePage() {
  return (
    <div>
      <ModuleHeader module="food" title="Add a recipe" back={{ href: "/food/recipes", label: "Recipes" }} />
      <RecipeForm />
    </div>
  );
}
