import { NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { studySessions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { timerPlanSchema, studySessionActionSchema } from "@/lib/study-shared";

function elapsedSeconds(row: typeof studySessions.$inferSelect, now: Date) {
  const prior = row.currentPhaseElapsedSeconds;
  if (row.status !== "running" || !row.phaseStartedAt) return prior;
  const until = row.phaseEndsAt && row.phaseEndsAt < now ? row.phaseEndsAt : now;
  return prior + Math.max(0, Math.floor((until.getTime() - row.phaseStartedAt.getTime()) / 1_000));
}

function phaseTotals(row: typeof studySessions.$inferSelect, seconds: number) {
  const plan = timerPlanSchema.parse(row.planJson);
  const phase = plan.phases[row.currentPhaseIndex];
  if (!phase) throw new Error("Study session has an invalid phase");
  return phase.kind === "focus"
    ? { focusSecondsElapsed: row.focusSecondsElapsed + seconds, breakSecondsElapsed: row.breakSecondsElapsed }
    : { focusSecondsElapsed: row.focusSecondsElapsed, breakSecondsElapsed: row.breakSecondsElapsed + seconds };
}

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Study session not found" }, { status: 404 });
  const parsed = studySessionActionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid timer action" }, { status: 400 });

  const [row] = await db.select().from(studySessions)
    .where(and(eq(studySessions.id, id), eq(studySessions.userId, user.id))).limit(1);
  if (!row) return NextResponse.json({ error: "Study session not found" }, { status: 404 });
  if (row.status !== "running" && row.status !== "paused") return NextResponse.json({ error: "This study session has already ended." }, { status: 409 });

  const now = new Date();
  const action = parsed.data;
  // Every action is computed from this row. Require it to still be current at
  // write time so two tabs cannot each apply a valid-looking but incompatible
  // transition (for example pause and advance) over one another.
  const currentRow = and(
    eq(studySessions.id, id),
    eq(studySessions.userId, user.id),
    // updated_at is microsecond-precision; the Date we read is millisecond.
    sql`date_trunc('milliseconds', ${studySessions.updatedAt}) = ${row.updatedAt.toISOString()}::timestamptz`,
  );
  let changed: { id: string }[];
  if (action.action === "pause") {
    if (row.status !== "running") return NextResponse.json({ error: "Timer is already paused." }, { status: 409 });
    const elapsed = elapsedSeconds(row, now);
    const remaining = row.phaseEndsAt ? Math.max(0, Math.ceil((row.phaseEndsAt.getTime() - now.getTime()) / 1_000)) : null;
    changed = await db.update(studySessions).set({ status: "paused", phaseStartedAt: now, phaseEndsAt: null, pausedRemainingSeconds: remaining, currentPhaseElapsedSeconds: elapsed, pauseCount: row.pauseCount + 1, updatedAt: now })
      .where(currentRow).returning({ id: studySessions.id });
  } else if (action.action === "resume") {
    if (row.status !== "paused") return NextResponse.json({ error: "Timer is already running." }, { status: 409 });
    changed = await db.update(studySessions).set({ status: "running", phaseStartedAt: now, phaseEndsAt: row.pausedRemainingSeconds === null ? null : new Date(now.getTime() + row.pausedRemainingSeconds * 1_000), pausedRemainingSeconds: null, updatedAt: now })
      .where(currentRow).returning({ id: studySessions.id });
  } else if (action.action === "add_time") {
    if (row.status === "paused") {
      changed = await db.update(studySessions).set({ pausedRemainingSeconds: (row.pausedRemainingSeconds ?? 0) + action.seconds, updatedAt: now })
        .where(currentRow).returning({ id: studySessions.id });
    } else if (row.phaseEndsAt) {
      changed = await db.update(studySessions).set({ phaseEndsAt: new Date(row.phaseEndsAt.getTime() + action.seconds * 1_000), updatedAt: now })
        .where(currentRow).returning({ id: studySessions.id });
    } else {
      // Flow has no countdown, so adding countdown seconds is intentionally a
      // no-op rather than a hidden state transition.
      changed = [{ id }];
    }
  } else if (action.action === "advance") {
    if (row.phaseEndsAt && row.phaseEndsAt > now) return NextResponse.json({ error: "Wait for this phase to finish, or end the session early." }, { status: 409 });
    const plan = timerPlanSchema.parse(row.planJson);
    const totals = phaseTotals(row, elapsedSeconds(row, now));
    const next = plan.phases[row.currentPhaseIndex + 1];
    if (!next) {
      changed = await db.update(studySessions).set({ ...totals, status: "completed", endedAt: now, phaseEndsAt: null, pausedRemainingSeconds: null, updatedAt: now })
        .where(currentRow).returning({ id: studySessions.id });
    } else {
      changed = await db.update(studySessions).set({ ...totals, status: "running", currentPhaseIndex: next.index, phaseStartedAt: now, phaseEndsAt: next.plannedSeconds === null ? null : new Date(now.getTime() + next.plannedSeconds * 1_000), pausedRemainingSeconds: null, currentPhaseElapsedSeconds: 0, updatedAt: now })
        .where(currentRow).returning({ id: studySessions.id });
    }
  } else {
    const totals = phaseTotals(row, elapsedSeconds(row, now));
    changed = await db.update(studySessions).set({ ...totals, status: action.early ? "cancelled" : "completed", endedAt: now, phaseEndsAt: null, pausedRemainingSeconds: null, endNote: action.checkin?.endNote ?? null, checkinFocus: action.checkin?.checkinFocus ?? null, checkinEnergy: action.checkin?.checkinEnergy ?? null, checkinNextStep: action.checkin?.checkinNextStep ?? null, updatedAt: now })
      .where(currentRow).returning({ id: studySessions.id });
  }
  if (changed.length !== 1) {
    return NextResponse.json({ error: "Timer changed in another tab. Refresh and try again." }, { status: 409 });
  }
  return NextResponse.json({ id });
}

/** Delete a finished session. A running or paused one must be ended first. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Study session not found" }, { status: 404 });
  const [row] = await db.select({ status: studySessions.status }).from(studySessions)
    .where(and(eq(studySessions.id, id), eq(studySessions.userId, user.id))).limit(1);
  if (!row) return NextResponse.json({ error: "Study session not found" }, { status: 404 });
  if (row.status === "running" || row.status === "paused") return NextResponse.json({ error: "End the session first." }, { status: 409 });
  // Filter on status again so a session started in another tab in the meantime is not deleted.
  const rows = await db.delete(studySessions)
    .where(and(eq(studySessions.id, id), eq(studySessions.userId, user.id), inArray(studySessions.status, ["completed", "cancelled"])))
    .returning({ id: studySessions.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "End the session first." }, { status: 409 });
}
