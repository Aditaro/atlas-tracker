import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Star } from "lucide-react";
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
    <div className="panels space-y-4">
      <ModuleHeader module="food" title={recipe.name} back={{ href: "/food", label: "Food" }} actions={<><Link href={`/food/recipes/${id}/edit`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Edit ${recipe.name}`}><Pencil className="size-[1.125rem]" /></Link><ActButton icon="delete" url={`/api/food/recipes/${id}`} method="DELETE" ask={`Delete “${recipe.name}”? Its ingredients and steps go too.`} preview={recipe.method} goTo="/food" aria-label={`Delete ${recipe.name}`}>Delete</ActButton></>} />

      <div className="empty:hidden">
        {facts.length || recipe.favourite ? <p className="flex items-center gap-1.5 text-sm text-text-secondary">{recipe.favourite ? <><Star className="size-4 fill-current text-body" aria-hidden /><span className="sr-only">Favourite.</span></> : null}{facts.join(", ")}</p> : null}
        {recipe.tags.length ? <p className="mt-0.5 text-sm text-text-muted">{recipe.tags.join(", ")}</p> : null}
      </div>

      <div><Card className="cut-card">
        <h2 className="mb-1 text-base font-semibold">Ingredients</h2>
        {ingredients.length > 0 ? <IngredientChecklist items={ingredients} /> : <p className="text-sm text-text-muted">No ingredients listed yet.</p>}
      </Card></div>

      <section>
        <CardHeader title="Method" />
        {steps.length > 0 ? (
          <ol className="-my-2">
            {steps.map((step, index) => (
              <li key={index} className="flex gap-3 py-2">
                <span aria-hidden data-numeric className="w-6 shrink-0 font-display text-xl leading-6 font-bold text-body">{index + 1}</span>
                <span className="min-w-0 text-base leading-relaxed break-words">{step}</span>
              </li>
            ))}
          </ol>
        ) : <p className="text-sm text-text-muted">No steps written yet.</p>}
      </section>

      {perServing.length > 0 ? (
        <section>
          <CardHeader title="Per serving" />
          <p data-numeric className="text-[0.9375rem]">{perServing.join(", ")}</p>
        </section>
      ) : null}

      {recipe.link ? <a href={recipe.link} target="_blank" rel="noreferrer noopener" className={buttonVariants()}>Open the original recipe</a> : null}
    </div>
  );
}
