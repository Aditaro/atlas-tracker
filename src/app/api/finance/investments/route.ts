import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { investments } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { investmentSchema } from "@/lib/finance/bill-schemas";
import { newId } from "@/lib/ids";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = investmentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form" }, { status: 400 });
  const id = parsed.data.id ?? newId();
  const [row] = await db.insert(investments).values({ id, userId: user.id, name: parsed.data.name, kind: parsed.data.kind }).onConflictDoNothing().returning({ id: investments.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: investments.id }).from(investments).where(and(eq(investments.id, id), eq(investments.userId, user.id))).limit(1);
  return mine ? NextResponse.json({ id: mine.id, replayed: true }) : NextResponse.json({ error: "You already track an investment with that name" }, { status: 409 });
}
