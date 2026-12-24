import { NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { MAX_TAGS, tagsField } from "@/lib/voice-shared";

const schema = z.object({ ids: z.array(z.string().uuid()).min(1).max(50_000), tags: tagsField.refine((t) => t.length > 0) });

class Full extends Error {}

/** Add tags to many purchases at once, or to none if one is full. What they already have stays, and sending it twice changes nothing. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a tag" }, { status: 400 });
  const added = sql.join(parsed.data.tags.map((t) => sql`${t}`), sql`, `);
  try {
    const tagged = await db.transaction(async (tx) => {
      const rows = await tx.update(transactions)
        .set({ tags: sql`(select array_agg(t order by first) from (select t, min(n) as first from unnest(${transactions.tags} || array[${added}]::text[]) with ordinality as u(t, n) group by t order by first limit ${sql.raw(String(MAX_TAGS))}) as kept)`, updatedAt: new Date() })
        .where(and(eq(transactions.userId, user.id), inArray(transactions.id, parsed.data.ids)))
        .returning({ tags: transactions.tags });
      if (rows.some((r) => !parsed.data.tags.every((t) => r.tags.includes(t)))) throw new Full();
      return rows.length;
    });
    return NextResponse.json({ tagged });
  } catch (error) {
    if (error instanceof Full) return NextResponse.json({ error: `One of these already has ${MAX_TAGS} tags, so nothing was added. Take a tag off it first.` }, { status: 409 });
    throw error;
  }
}
