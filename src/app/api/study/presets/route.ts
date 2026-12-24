import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { studyPresets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { studyPresetInputSchema } from "@/lib/study-shared";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const parsed = studyPresetInputSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the timer settings", detail: parsed.error.flatten().fieldErrors }, { status: 400 });

  const id = parsed.data.id ?? newId();
  const [{ nextSort }] = await db.select({ nextSort: sql<number>`coalesce(max(${studyPresets.sort}), -1) + 1` })
    .from(studyPresets).where(eq(studyPresets.userId, user.id));
  const [row] = await db.insert(studyPresets).values({ id, userId: user.id, ...parsed.data, sort: nextSort })
    .onConflictDoNothing().returning({ id: studyPresets.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [existing] = await db.select({ id: studyPresets.id }).from(studyPresets)
    .where(and(eq(studyPresets.id, id), eq(studyPresets.userId, user.id))).limit(1);
  if (existing) return NextResponse.json({ id, replayed: true });
  return NextResponse.json({ error: "Could not save timer preset" }, { status: 409 });
}
