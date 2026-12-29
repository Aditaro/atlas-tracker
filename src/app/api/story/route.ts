import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { storySteps, userPreferences, xpEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { getStory } from "@/lib/queries/story";
import { userToday } from "@/lib/queries/today";
import { arcOf, BOSS_XP } from "@/lib/story/rules";
import { STORY_IDS } from "@/lib/story/types";

const step = z.number().int().positive();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("choose"), story: z.enum([...STORY_IDS, "off"]) }),
  // `step` is the chapter to open, or the one whose boss fell, so a second tap changes nothing.
  z.object({ action: z.literal("open"), story: z.enum(STORY_IDS), step }),
  z.object({ action: z.literal("look"), on: z.boolean() }),
  z.object({ action: z.literal("win"), story: z.enum(STORY_IDS), step }),
]);

/** Follow a story, wear its look or not, open its next chapter, or finish off a boss with nothing left. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the story" }, { status: 400 });
  const input = parsed.data, today = userToday(user.timezone);

  if (input.action === "look") {
    await db.update(userPreferences).set({ storyLook: input.on, updatedAt: new Date() }).where(eq(userPreferences.userId, user.id));
    return NextResponse.json({ ok: true });
  }
  if (input.action === "choose") {
    await db.transaction(async (tx) => {
      await tx.insert(userPreferences).values({ userId: user.id, story: input.story })
        .onConflictDoUpdate({ target: userPreferences.userId, set: { story: input.story, updatedAt: new Date() } });
      if (input.story !== "off") await tx.insert(storySteps).values({ id: newId(), userId: user.id, story: input.story, step: 1, openedOn: today }).onConflictDoNothing();
    });
    return NextResponse.json({ ok: true });
  }

  const { now } = await getStory(user.id, today);
  if (now?.id !== input.story) return NextResponse.json({ error: "You are following another story now." }, { status: 409 });
  if (input.action === "open") {
    if (input.step === now.step) return NextResponse.json({ ok: true });
    if (now.next.state !== "ready" || input.step !== now.step + 1) return NextResponse.json({ error: "That chapter isn't open yet." }, { status: 409 });
    await db.insert(storySteps).values({ id: newId(), userId: user.id, story: now.id, step: input.step, openedOn: today }).onConflictDoNothing();
    return NextResponse.json({ ok: true });
  }
  if (input.step !== now.step || !now.boss) return NextResponse.json({ error: "There is no fight here." }, { status: 409 });
  if (now.won) return NextResponse.json({ ok: true });
  if (now.boss.fight.left > 0) return NextResponse.json({ error: "It still has some fight left." }, { status: 409 });
  await db.transaction(async (tx) => {
    await tx.update(storySteps).set({ wonOn: today }).where(and(eq(storySteps.userId, user.id), eq(storySteps.story, now.id), eq(storySteps.step, now.step)));
    await tx.insert(xpEvents).values({ id: newId(), userId: user.id, sourceType: "achievement", sourceId: user.id, amount: BOSS_XP, reason: `boss:${now.id}:${arcOf(now.step)}` }).onConflictDoNothing();
  });
  return NextResponse.json({ ok: true });
}
