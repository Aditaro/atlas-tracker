import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { recipes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { recipeSchema } from "@/lib/recipes";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = recipeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { id: clientId, ...values } = parsed.data;
  const id = clientId ?? newId();
  const [row] = await db.insert(recipes).values({ ...values, id, userId: user.id }).onConflictDoNothing().returning({ id: recipes.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, id), eq(recipes.userId, user.id))).limit(1);
  return mine ? NextResponse.json({ id: mine.id, replayed: true }) : NextResponse.json({ error: "That recipe id is already in use" }, { status: 409 });
}
