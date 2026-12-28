import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { IngredientChecklist } from "@/components/food/ingredient-checklist";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { toLines } from "@/lib/recipes";
import { getRecipe } from "@/lib/queries/recipes";

export const metadata = { title: "Recipe" };

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const recipe = await getRecipe(user.id, id);
  if (!recipe) notFound();

  const ingredients = toLines(recipe.ingredients);
  const steps = toLines(recipe.method);
  // Only the numbers you typed in. Unknown stays hidden rather than shown as zero.
  const perServing = [
    recipe.kcal != null && `${recipe.kcal} kcal`,
    recipe.proteinG != null && `${recipe.proteinG} g protein`,
    recipe.carbsG != null && `${recipe.carbsG} g carbs`,
    recipe.fatG != null && `${recipe.fatG} g fat`,
  ].filter(Boolean);
  const facts = [
    recipe.minutes != null && `${recipe.minutes} min`,
    recipe.servings != null && `${recipe.servings} ${recipe.servings === 1 ? "serving" : "servings"}`,
  ].filter(Boolean);

  return (
    <div>
      <ModuleHeader module="food" title={recipe.name} back={{ href: "/food", label: "Food" }} actions={<><Link href={`/food/recipes/${id}/edit`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Edit ${recipe.name}`}><Pencil className="size-[1.125rem]" /></Link><ActButton icon="delete" url={`/api/food/recipes/${id}`} method="DELETE" ask={`Delete “${recipe.name}”? Its ingredients and steps go too.`} preview={recipe.method} goTo="/food" aria-label={`Delete ${recipe.name}`}>Delete</ActButton></>} />

      {recipe.tags.length > 0 || facts.length > 0 || recipe.favourite ? (
        <p className="mt-1 text-sm text-text-muted">
          {[recipe.favourite && "Favourite", ...facts, ...recipe.tags].filter(Boolean).join(" · ")}
        </p>
      ) : null}

      <div className="mt-4 space-y-3">
        <Card>
          <CardHeader title="Ingredients" />
          {ingredients.length > 0 ? <IngredientChecklist items={ingredients} /> : <p className="text-sm text-text-muted">No ingredients listed yet.</p>}
        </Card>

        <Card>
          <CardHeader title="Method" />
          {steps.length > 0 ? (
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              {steps.map((step, index) => <li key={index}>{step}</li>)}
            </ol>
          ) : (
            <p className="text-sm text-text-muted">No steps written yet.</p>
          )}
        </Card>

        {perServing.length > 0 ? (
          <Card>
            <CardHeader title="Per serving" />
            <p className="text-sm">{perServing.join(" · ")}</p>
          </Card>
        ) : null}

        {recipe.link ? (
          <a href={recipe.link} target="_blank" rel="noreferrer noopener" className={buttonVariants({ variant: "surface" })}>
            Open the original recipe
          </a>
        ) : null}

      </div>
    </div>
  );
}
