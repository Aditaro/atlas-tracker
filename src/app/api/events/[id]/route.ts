import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { eventPhotos, events, files } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { instantIn } from "@/lib/calendar/instant";
import { eventInputSchema } from "@/lib/calendar/shared";

/** Edit an event. */
export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  /*
   * A path segment is not a UUID until it has been checked. Handing "abc" to a
   * uuid column raises 22P02 and surfaces as a 500 — an unhandled error for
   * what is only a mistyped URL.
   */
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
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

  // Scoped by user id as well as row id — never trust the path alone.
  const [row] = await db
    .update(events)
    .set({
      title: input.title,
      description: input.description || null,
      startsAt: instantIn(
        user.timezone,
        input.date,
        input.startTime ?? "00:00",
      ) as unknown as Date,
      endsAt: (input.endTime
        ? instantIn(user.timezone, input.date, input.endTime)
        : null) as unknown as Date | null,
      allDay: !input.startTime,
      kind: input.kind,
      location: input.location || null,
      withWhom: input.withWhom || null,
      rating: input.rating ?? null,
      updatedAt: new Date(),
    })
    .where(and(eq(events.id, id), eq(events.userId, user.id)))
    .returning({ id: events.id });

  if (!row) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  return NextResponse.json({ id: row.id });
}

/** Delete an event. Nothing hangs off it, so this is a real delete. */
export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  /*
   * A path segment is not a UUID until it has been checked. Handing "abc" to a
   * uuid column raises 22P02 and surfaces as a 500 — an unhandled error for
   * what is only a mistyped URL.
   */
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }


  // The photo rows cascade with the event, but their files (and bytes) do not: delete those too.
  const deleted = await db.transaction(async (tx) => {
    const photoFiles = await tx
      .select({ fileId: eventPhotos.fileId })
      .from(eventPhotos)
      .innerJoin(events, eq(events.id, eventPhotos.eventId))
      .where(and(eq(eventPhotos.eventId, id), eq(events.userId, user.id)));
    const gone = await tx
      .delete(events)
      .where(and(eq(events.id, id), eq(events.userId, user.id)))
      .returning({ id: events.id });
    if (gone.length && photoFiles.length) {
      await tx.delete(files).where(and(eq(files.userId, user.id), inArray(files.id, photoFiles.map((p) => p.fileId))));
    }
    return gone;
  });

  // Already gone is the state the caller wanted; a replayed delete from the
  // outbox must not stall the queue behind it.
  return NextResponse.json({ id, deleted: deleted.length });
}
