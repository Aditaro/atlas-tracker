import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { accounts, investments, recurringBills, userPreferences, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { decimalsForCurrency } from "@/lib/money";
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
  // Amounts are whole numbers of the smallest coin, so ₹500.00 would read as ¥50,000.
  if (decimalsForCurrency(input.currency) !== decimalsForCurrency(user.currency)) {
    const saved = await Promise.all([accounts, recurringBills, investments].map((t) => db.select({ id: t.id }).from(t).where(eq(t.userId, user.id)).limit(1)));
    if (saved.some((rows) => rows.length)) return NextResponse.json({ error: `You already have money saved in ${user.currency}, and ${input.currency} counts in different units, so your amounts would come out wrong.` }, { status: 409 });
  }
  await db.transaction(async (tx) => {
    // Every account is in your one currency.
    if (input.currency !== user.currency) await tx.update(accounts).set({ currency: input.currency }).where(eq(accounts.userId, user.id));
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
