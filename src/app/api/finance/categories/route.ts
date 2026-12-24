import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { categoryInputSchema } from "@/lib/finance/shared";
import { isUuid, newId } from "@/lib/ids";
import { ownsCategory } from "@/lib/queries/finance";

/**
 * Add a category, usually from inside the entry form.
 *
 * Being sent away to a settings screen to create "Vet" mid-entry is how a
 * transaction ends up uncategorised forever, so this exists to be called
 * without leaving the form.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = categoryInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;

  // A UUID in the body is not proof it is yours. Without this, a category can
  // be parented into a stranger's tree — the one id in the module that was not
  // scoped, while ownedAccountIds and ownsCategory scope everything else.
  if (input.parentId && !(await ownsCategory(user.id, input.parentId))) {
    return NextResponse.json({ error: "Category not found" }, { status: 404 });
  }

  const id = isUuid(body?.id) ? body.id : newId();

  const [{ nextSort }] = await db
    .select({ nextSort: sql<number>`coalesce(max(${categories.sort}), -1) + 1` })
    .from(categories)
    .where(eq(categories.userId, user.id));

  const [row] = await db
    .insert(categories)
    .values({
      id,
      userId: user.id,
      name: input.name,
      kind: input.kind,
      parentId: input.parentId || null,
      color: input.color || null,
      sort: nextSort,
    })
    .onConflictDoNothing()
    .returning({ id: categories.id, name: categories.name, kind: categories.kind });

  /*
   * A name collision is not a failure here. `categories_user_name_kind_uq`
   * means "Food" already exists — returning it is what the caller wanted, and
   * an error would leave them staring at a form that refuses a name they can
   * see is missing from the list.
   */
  if (!row) {
    const [existing] = await db
      .select({ id: categories.id, name: categories.name, kind: categories.kind })
      .from(categories)
      .where(
        and(
          eq(categories.userId, user.id),
          eq(categories.name, input.name),
          eq(categories.kind, input.kind),
        ),
      )
      .limit(1);
    if (existing) return NextResponse.json({ ...existing, replayed: true });
    return NextResponse.json({ error: "Could not create" }, { status: 409 });
  }

  return NextResponse.json(row, { status: 201 });
}
