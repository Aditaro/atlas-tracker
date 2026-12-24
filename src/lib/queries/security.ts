import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { twoFactorAuth, twoFactorRecoveryCodes } from "@/db/schema";

export async function getTwoFactorStatus(userId: string) {
  const [factorRows, unused] = await Promise.all([
    db.select({ verifiedAt: twoFactorAuth.verifiedAt }).from(twoFactorAuth).where(eq(twoFactorAuth.userId, userId)).limit(1),
    db.select({ id: twoFactorRecoveryCodes.id }).from(twoFactorRecoveryCodes).where(and(eq(twoFactorRecoveryCodes.userId, userId), isNull(twoFactorRecoveryCodes.usedAt))),
  ]);
  return { enabled: Boolean(factorRows[0]?.verifiedAt), recoveryCodesRemaining: unused.length };
}
