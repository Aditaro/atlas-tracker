import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { musclesIn } from "@/lib/fitness/match";
import { getExerciseFinder } from "@/lib/queries/fitness";

const body = z.object({ text: z.string().max(4000) });

/** What the workout or routine you are writing works. Reads only; POST because the text can be long and is yours. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That's too long" }, { status: 400 });
  return NextResponse.json({ muscles: musclesIn(parsed.data.text, await getExerciseFinder(user.id)) });
}
