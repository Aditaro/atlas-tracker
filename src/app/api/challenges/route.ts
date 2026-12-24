import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { challengeAttempts, challengeRules, challenges } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { challengeInputSchema } from "@/lib/challenges-shared";
import { newId } from "@/lib/ids";
import { userToday } from "@/lib/queries/today";

/** Create an active challenge and its first attempt as one atomic operation. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const parsed = challengeInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the challenge", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const id = input.id ?? newId();
  const today = userToday(user.timezone);
  const created = await db.transaction(async (tx) => {
    const [challenge] = await tx
      .insert(challenges)
      .values({
        id,
        userId: user.id,
        name: input.name,
        description: input.description || null,
        durationDays: input.durationDays,
        strictMode: input.strictMode,
        status: "active",
      })
      .onConflictDoNothing()
      .returning({ id: challenges.id });
    if (!challenge) return false;

    await tx.insert(challengeAttempts).values({
      id: newId(),
      challengeId: id,
      attemptNo: 1,
      startedOn: today,
    });
    await tx.insert(challengeRules).values(
      input.rules.map((rule, sort) => ({
        id: newId(),
        challengeId: id,
        label: rule.label,
        kind: rule.kind,
        targetValue: rule.kind === "bool" ? null : rule.targetValue ?? 1,
        unit: rule.unit || null,
        sort,
      })),
    );
    return true;
  });

  if (!created) {
    const [existing] = await db
      .select({ id: challenges.id })
      .from(challenges)
      .where(and(eq(challenges.id, id), eq(challenges.userId, user.id)))
      .limit(1);
    if (existing) return NextResponse.json({ id, replayed: true });
    return NextResponse.json({ error: "Could not create challenge" }, { status: 409 });
  }
  return NextResponse.json({ id }, { status: 201 });
}
