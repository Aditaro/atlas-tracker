import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { userPreferences, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { updateSettingsSchema } from "@/lib/settings-shared";

/** Update only user-owned, app-wide choices—never module-specific configuration. */
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const parsed = updateSettingsSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check your settings", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        name: input.name || null,
        timezone: input.timezone,
        currency: input.currency,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await tx
      .insert(userPreferences)
      .values({
        userId: user.id,
        theme: input.theme,
        weekStartsOn: input.weekStartsOn,
        storageDays: input.storageDays ?? 30,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          theme: input.theme,
          weekStartsOn: input.weekStartsOn,
          ...(input.storageDays === undefined ? {} : { storageDays: input.storageDays }),
          updatedAt: new Date(),
        },
      });
  });

  return NextResponse.json({ ok: true });
}
