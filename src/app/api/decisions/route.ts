import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { decisionLinks, decisions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { decisionInputSchema } from "@/lib/decisions-shared";
import { decisionLinkSourceExists } from "@/lib/decision-links-server";
import { newId } from "@/lib/ids";

/** Create one immutable decision record. Follow-up learning belongs in reviews. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = decisionInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the decision", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const input = parsed.data;
  const { links, ...decision } = input;
  // Validate every polymorphic source before creating anything. This is both
  // an ownership boundary and an all-or-nothing contract for a decision.
  const sourcesExist = await Promise.all(links.map((link) => decisionLinkSourceExists(user.id, link.sourceType, link.sourceId)));
  if (sourcesExist.some((exists) => !exists)) {
    return NextResponse.json({ error: "One of those records is unavailable." }, { status: 404 });
  }
  const id = input.id ?? newId();
  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(decisions)
      .values({ id, userId: user.id, ...decision, status: "active" })
      .onConflictDoNothing()
      .returning({ id: decisions.id });
    if (!row) return false;
    if (links.length > 0) {
      await tx.insert(decisionLinks).values(links.map((link) => ({ id: newId(), decisionId: id, ...link })));
    }
    return true;
  });
  if (created) return NextResponse.json({ id }, { status: 201 });

  const [existing] = await db
    .select({ id: decisions.id })
    .from(decisions)
    .where(and(eq(decisions.id, id), eq(decisions.userId, user.id)))
    .limit(1);
  if (existing) return NextResponse.json({ id, replayed: true });
  return NextResponse.json({ error: "Could not create decision" }, { status: 409 });
}
