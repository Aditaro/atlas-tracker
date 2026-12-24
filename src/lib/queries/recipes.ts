import "server-only";

import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { recipes } from "@/db/schema";
import { isUuid } from "@/lib/ids";

export type RecipeRow = typeof recipes.$inferSelect;

/** Escape LIKE wildcards in the user's text. Postgres uses backslash as the default escape. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

/** Favourites first, then by name. */
export async function listRecipes(
  userId: string,
  { search, tag }: { search?: string; tag?: string } = {},
): Promise<RecipeRow[]> {
  const term = search?.trim();
  const pattern = term ? `%${escapeLike(term)}%` : "";
  return db
    .select()
    .from(recipes)
    .where(
      and(
        eq(recipes.userId, userId),
        term ? or(ilike(recipes.name, pattern), ilike(recipes.ingredients, pattern)) : undefined,
        tag ? sql`${tag.trim().toLowerCase()} = any(${recipes.tags})` : undefined,
      ),
    )
    .orderBy(desc(recipes.favourite), asc(recipes.name));
}

export async function getRecipe(userId: string, id: string): Promise<RecipeRow | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select()
    .from(recipes)
    .where(and(eq(recipes.id, id), eq(recipes.userId, userId)))
    .limit(1);
  return row ?? null;
}

/** Every tag you've used on a recipe, distinct and sorted. */
export async function getRecipeTags(userId: string): Promise<string[]> {
  const rows = await db.select({ tags: recipes.tags }).from(recipes).where(eq(recipes.userId, userId));
  return [...new Set(rows.flatMap((row) => row.tags))].sort();
}
