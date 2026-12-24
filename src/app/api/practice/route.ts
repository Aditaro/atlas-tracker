import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { practiceProblems } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { problemSchema } from "@/lib/practice";
import { syncSolvedPoint } from "@/lib/practice-sync";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = problemSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { id: clientId, ...v } = parsed.data;
  const id = clientId ?? newId();
  const created = await db.transaction(async (tx) => {
    const [row] = await tx.insert(practiceProblems).values({ ...v, id, userId: user.id }).onConflictDoNothing().returning({ id: practiceProblems.id });
    if (row) await syncSolvedPoint(tx, user.id, v.date);
    return row;
  });
  if (created) return NextResponse.json({ id: created.id }, { status: 201 });
  const [mine] = await db.select({ id: practiceProblems.id }).from(practiceProblems).where(and(eq(practiceProblems.id, id), eq(practiceProblems.userId, user.id))).limit(1);
  return mine ? NextResponse.json({ id: mine.id, replayed: true }) : NextResponse.json({ error: "Could not save" }, { status: 409 });
}
