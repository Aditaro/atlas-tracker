import { writeFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { eq, isNull, or } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { appLog } from "@/db/schema";
import { logError } from "@/lib/app-log";
import { getCurrentUser } from "@/lib/auth";

const diagnosticSchema = z.object({
  area: z.string().min(1).max(80),
  message: z.string().min(1).max(500),
  digest: z.string().max(200).optional(),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const parsed = diagnosticSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid diagnostic", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { area, message, digest } = parsed.data;
  await logError(area, message, user.id, digest);
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  await db
    .delete(appLog)
    .where(or(eq(appLog.userId, user.id), isNull(appLog.userId)));
  if (process.env.ATLAS_LOG) await writeFile(process.env.ATLAS_LOG, "");
  return NextResponse.json({ ok: true });
}
