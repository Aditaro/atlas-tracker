import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { wishes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { wishSchema } from "@/lib/finance/wishes";
import { ownsCategory } from "@/lib/queries/finance";
import { ownedWish } from "@/lib/queries/wishes";

/** Something you want. It joins the end of the list. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = wishSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the name and price" }, { status: 400 });
  const wish = parsed.data;
  if (wish.categoryId && !(await ownsCategory(user.id, wish.categoryId))) return NextResponse.json({ error: "Category not found" }, { status: 404 });
  const [row] = await db.insert(wishes).values({ ...wish, userId: user.id, sort: sql`(select coalesce(max(sort), 0) + 1 from wishes where user_id = ${user.id})` }).onConflictDoNothing().returning({ id: wishes.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  return (await ownedWish(user.id, wish.id)) ? NextResponse.json({ id: wish.id, replayed: true }) : NextResponse.json({ error: "Could not save" }, { status: 409 });
}
