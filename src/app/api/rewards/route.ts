import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { rewards } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const schema = z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(80), cost: z.number().int().min(1).max(100_000) });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const [row] = await db.insert(rewards).values({ ...parsed.data, userId: user.id }).onConflictDoNothing().returning({ id: rewards.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: rewards.id }).from(rewards).where(and(eq(rewards.id, parsed.data.id), eq(rewards.userId, user.id))).limit(1);
  return mine ? NextResponse.json({ id: mine.id, replayed: true }) : NextResponse.json({ error: "Could not create" }, { status: 409 });
}
