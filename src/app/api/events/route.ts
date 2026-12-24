import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { instantIn } from "@/lib/calendar/instant";
import { eventInputSchema } from "@/lib/calendar/shared";
import { newId } from "@/lib/ids";

/** Add something to the calendar. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = eventInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const id = input.id ?? newId();

  const startsAt = instantIn(user.timezone, input.date, input.startTime ?? "00:00");
  const endsAt = input.endTime
    ? instantIn(user.timezone, input.date, input.endTime)
    : null;

  const [row] = await db
    .insert(events)
    .values({
      id,
      userId: user.id,
      title: input.title,
      description: input.description || null,
      startsAt: startsAt as unknown as Date,
      endsAt: endsAt as unknown as Date | null,
      allDay: !input.startTime,
      kind: input.kind,
      location: input.location || null,
      withWhom: input.withWhom || null,
      rating: input.rating ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: events.id });

  if (!row) {
    const [existing] = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, id), eq(events.userId, user.id)))
      .limit(1);
    if (existing) return NextResponse.json({ id: existing.id, replayed: true });
    return NextResponse.json({ error: "Could not create" }, { status: 409 });
  }

  return NextResponse.json({ id: row.id }, { status: 201 });
}
