import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { studyPresets, studySessions, tasks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUniqueViolation } from "@/lib/db-errors";
import { newId } from "@/lib/ids";
import { buildTimerPlan } from "@/lib/study-timer";
import { startStudySessionSchema, timerPlanSchema } from "@/lib/study-shared";

/** Start one durable timer. A database partial unique index is the final guard against two active timers. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = startStudySessionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the study session", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const input = parsed.data;
  const id = input.id ?? newId();

  const [already] = await db.select({ id: studySessions.id }).from(studySessions)
    .where(and(eq(studySessions.id, id), eq(studySessions.userId, user.id))).limit(1);
  if (already) return NextResponse.json({ id, replayed: true });

  let plan: unknown = input.plan;
  if (input.presetId) {
    const [preset] = await db.select().from(studyPresets)
      .where(and(eq(studyPresets.id, input.presetId), eq(studyPresets.userId, user.id), eq(studyPresets.archived, false))).limit(1);
    if (!preset) return NextResponse.json({ error: "Timer preset not found" }, { status: 404 });
    plan = buildTimerPlan(preset);
  }
  const safePlan = timerPlanSchema.parse(plan);

  if (input.taskId) {
    const [task] = await db.select({ id: tasks.id }).from(tasks)
      .where(and(eq(tasks.id, input.taskId), eq(tasks.userId, user.id))).limit(1);
    if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const now = new Date();
  const first = safePlan.phases[0];
  const phaseEndsAt = first.plannedSeconds === null ? null : new Date(now.getTime() + first.plannedSeconds * 1_000);
  try {
    const [row] = await db.insert(studySessions).values({
      id, userId: user.id, presetId: input.presetId ?? null, taskId: input.taskId ?? null,
      intention: input.intention, notes: input.notes || null, method: input.method ?? null, planJson: safePlan,
      status: "running", currentPhaseIndex: 0, phaseStartedAt: now, phaseEndsAt,
      pausedRemainingSeconds: null, currentPhaseElapsedSeconds: 0, startedAt: now,
    }).returning({ id: studySessions.id });
    return NextResponse.json({ id: row.id }, { status: 201 });
  } catch (error) {
    // Postgres partial unique-index violation means another active timer won.
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: "Finish or resume your current study session first." }, { status: 409 });
    }
    throw error;
  }
}
