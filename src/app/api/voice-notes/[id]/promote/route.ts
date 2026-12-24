import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { ideas, voiceNotes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";

/** By hand only: turn a voice note into an idea (its title and typed note). Once; a second call is a 409. */
export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const result = await db.transaction(async (tx) => {
    const [note] = await tx.select().from(voiceNotes).where(and(eq(voiceNotes.id, id), eq(voiceNotes.userId, user.id))).for("update");
    if (!note) return { status: 404 as const };
    if (note.promotedIdeaId) return { status: 409 as const };
    const [idea] = await tx.insert(ideas).values({ userId: user.id, title: note.title ?? `Voice note, ${note.date}`, body: note.note }).returning({ id: ideas.id });
    await tx.update(voiceNotes).set({ promotedIdeaId: idea.id }).where(eq(voiceNotes.id, id));
    return { status: 201 as const, ideaId: idea.id };
  });
  if (result.status === 404) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (result.status === 409) return NextResponse.json({ error: "Already turned into an idea" }, { status: 409 });
  return NextResponse.json({ ideaId: result.ideaId }, { status: 201 });
}
