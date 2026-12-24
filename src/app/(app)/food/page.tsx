import Link from "next/link";
import { Plus, Star } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getRecipeTags, listRecipes } from "@/lib/queries/recipes";

export const metadata = { title: "Food" };

/** Searching only helps once there are a few to look through. */
const SEARCH_FROM = 6;

export default async function FoodPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tag?: string }>;
}) {
  const { q, tag } = await searchParams;
  const user = await requireUser();
  const [list, tags] = await Promise.all([
    listRecipes(user.id, { search: q, tag }),
    getRecipeTags(user.id),
  ]);
  const filtered = Boolean(q?.trim() || tag);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader module="food" title="Food" />
        <Link href="/food/log" className={buttonVariants({ variant: "primary", size: "sm" }) + " mt-3"}>
          <Plus className="size-4" aria-hidden />
          Track food
        </Link>
      </div>

      <div className="mt-6 mb-2 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-text-secondary">Your recipes</h2>
        <Link href="/food/recipes/new" aria-label="Add a recipe" className={buttonVariants({ variant: "surface", size: "sm" })}><Plus className="size-4" aria-hidden />Recipe</Link>
      </div>

      {list.length > SEARCH_FROM || filtered ? (
      <form className="mb-3 flex gap-2">
        {tag ? <input type="hidden" name="tag" value={tag} /> : null}
        <label className="flex-1">
          <span className="sr-only">Search recipes</span>
          <input type="search" name="q" defaultValue={q ?? ""} placeholder="Name or ingredient" className="h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text" />
        </label>
        <button type="submit" className={buttonVariants({ variant: "surface" })}>Search</button>
      </form>
      ) : null}

      {tags.length > 0 ? (
        <div className="mb-3 flex flex-wrap gap-2">
          <Link href="/food" aria-current={tag ? undefined : "page"} className={chip(!tag)}>All</Link>
          {tags.map((t) => (
            <Link key={t} href={`/food?tag=${encodeURIComponent(t)}`} aria-current={tag === t ? "page" : undefined} className={chip(tag === t)}>
              {t}
            </Link>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        {list.length === 0 ? (
          <Card>
            <EmptyState
              message={filtered ? "No recipes match that. Try another name, ingredient or tag." : "No recipes yet. Save one you cook often, with its ingredients and method."}
              action={filtered ? null : <Link href="/food/recipes/new" className={buttonVariants({ variant: "primary", size: "sm" })}>Add a recipe</Link>}
            />
          </Card>
        ) : (
          list.map((recipe) => (
            <Link key={recipe.id} href={`/food/recipes/${recipe.id}`} className="block min-h-11 rounded-card border border-border bg-surface p-4 hover:bg-surface-2">
              <div className="flex items-center gap-2">
                <span className="font-medium text-text">{recipe.name}</span>
                {recipe.favourite ? (
                  <span className="inline-flex items-center gap-1 text-xs text-text-muted">
                    <Star className="size-3.5 fill-current" aria-hidden />
                    Favourite
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-text-muted">{[recipe.minutes ? `${recipe.minutes} min` : null, recipe.servings ? `Serves ${recipe.servings}` : null, ...recipe.tags].filter(Boolean).join(" · ")}</p>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}

function chip(active: boolean) {
  return `inline-flex min-h-11 items-center rounded-full border px-3 text-sm ${active ? "border-accent bg-accent text-accent-ink" : "border-border bg-surface-2 text-text-secondary"}`;
}
