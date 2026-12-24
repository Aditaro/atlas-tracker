import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { hobbies } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { hobbyInputSchema } from "@/lib/mind-shared";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = hobbyInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the name" }, { status: 400 });
  const id = parsed.data.id ?? newId();
  const [row] = await db.insert(hobbies).values({ id, userId: user.id, name: parsed.data.name }).onConflictDoNothing().returning({ id: hobbies.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: hobbies.id }).from(hobbies).where(and(eq(hobbies.id, id), eq(hobbies.userId, user.id))).limit(1);
  return mine ? NextResponse.json({ id: mine.id, replayed: true }) : NextResponse.json({ error: "You already have a hobby with that name" }, { status: 409 });
}
