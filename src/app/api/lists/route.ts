import { NextResponse } from "next/server";
import { db } from "@/db";
import { lists } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { listInputSchema } from "@/lib/lists-shared";
import { getList } from "@/lib/queries/lists";

/** Start a list. The client's id makes a retry land on the same one. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = listInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Give the list a name" }, { status: 400 });
  const { name, id = newId() } = parsed.data;
  const [row] = await db.insert(lists).values({ id, userId: user.id, name }).onConflictDoNothing().returning({ id: lists.id });
  if (row) return NextResponse.json({ id }, { status: 201 });
  return (await getList(user.id, id)) ? NextResponse.json({ id, replayed: true }) : NextResponse.json({ error: "Could not create list" }, { status: 409 });
}
