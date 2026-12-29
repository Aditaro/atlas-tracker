import Link from "next/link";
import { Plus, Star } from "lucide-react";
import { TodayGoals } from "@/components/food/daily-goals";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader, EmptyState } from "@/components/ui/card";
import { chip } from "@/components/ui/chip";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { getMacroWeek, getTargets } from "@/lib/queries/nutrition";
import { getRecipeTags, listRecipes, type RecipeRow } from "@/lib/queries/recipes";
import { userToday } from "@/lib/queries/today";
import { toLines } from "@/lib/recipes";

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
  const [list, tags, week, targets] = await Promise.all([
    listRecipes(user.id, { search: q, tag }),
    getRecipeTags(user.id),
    getMacroWeek(user.id, userToday(user.timezone)),
    getTargets(user.id),
  ]);
  const hasGoals = [targets.kcal, targets.proteinG, targets.carbsG, targets.fatG].some((goal) => goal != null);
  const filtered = Boolean(q?.trim() || tag);

  return (
    <div className="panels space-y-4">
      <ModuleHeader module="food" title="Food" actions={<Link href="/food/log" className={buttonVariants({ variant: "primary", size: "sm" })}><Plus className="size-4" aria-hidden />Track food</Link>} />

      {hasGoals ? <Link href="/food/log" className="press block"><TodayGoals today={week[week.length - 1]} targets={targets} /></Link> : null}

      <section aria-label="Your recipes">
        <CardHeader title="Your recipes" action={<Link href="/food/recipes/new" aria-label="Add a recipe" className={buttonVariants({ variant: "ghost", size: "sm", className: "-mr-3" })}><Plus className="size-4" aria-hidden />Recipe</Link>} />

        {list.length > SEARCH_FROM || filtered ? (
        <form className="mb-3 flex gap-2">
          {tag ? <input type="hidden" name="tag" value={tag} /> : null}
          <label className="flex-1">
            <span className="sr-only">Search recipes</span>
            <input type="search" name="q" defaultValue={q ?? ""} placeholder="Name or ingredient" className="h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-base text-text" />
          </label>
          <button type="submit" className={buttonVariants({ variant: "surface" })}>Search</button>
        </form>
        ) : null}

        {tags.length > 0 ? (
          <nav aria-label="Recipe tags" className="mb-3 flex flex-wrap gap-2">
            <Link href="/food" aria-current={tag ? undefined : "page"} className={chip(!tag)}>All</Link>
            {tags.map((t) => (
              <Link key={t} href={`/food?tag=${encodeURIComponent(t)}`} aria-current={tag === t ? "page" : undefined} className={chip(tag === t)}>
                {t}
              </Link>
            ))}
          </nav>
        ) : null}

        {list.length === 0 ? (
          <EmptyState
            icon={MODULES.food.icon}
            family="body"
            message={filtered ? "No recipes match that. Try another name, ingredient or tag." : "No recipes yet. Save one you cook often, with its ingredients and method."}
            action={filtered ? null : <Link href="/food/recipes/new" className={buttonVariants()}>Add a recipe</Link>}
          />
        ) : (
          <ul className="grid grid-cols-2 gap-3">{list.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} />)}</ul>
        )}
      </section>
    </div>
  );
}

/** A recipe like the card you'd keep in a box: its name, what goes in, and how long it takes. */
function RecipeCard({ recipe: r }: { recipe: RecipeRow }) {
  const effort = r.minutes ? `${r.minutes} min` : r.servings ? `Serves ${r.servings}` : r.tags[0];
  return (
    <li>
      <Link href={`/food/recipes/${r.id}`} className="press flex h-full min-h-36 flex-col rounded-card bg-surface-2 p-3">
        <span className="line-clamp-3 font-display text-base leading-5 font-semibold break-words">{r.name}</span>
        <span className="mt-1 line-clamp-3 text-[0.8125rem] leading-[1.35] text-text-muted">{toLines(r.ingredients).join(", ")}</span>
        <span className="mt-auto flex items-center justify-between gap-2 pt-3 text-[0.8125rem] text-text-secondary">
          {effort}{r.favourite ? <><Star className="ml-auto size-4 fill-current text-body" aria-hidden /><span className="sr-only">Favourite</span></> : null}
        </span>
      </Link>
    </li>
  );
}
