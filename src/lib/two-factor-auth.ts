import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { twoFactorAuth, twoFactorRecoveryCodes } from "@/db/schema";
import { decryptTotpSecret, normaliseRecoveryCode, verifyTotp } from "@/lib/two-factor";

/** Verify a TOTP code or consume exactly one recovery code. */
export async function verifySecondFactor(userId: string, candidate: string) {
  const [factor] = await db.select({ encryptedSecret: twoFactorAuth.encryptedSecret, verifiedAt: twoFactorAuth.verifiedAt })
    .from(twoFactorAuth).where(eq(twoFactorAuth.userId, userId)).limit(1);
  if (!factor?.verifiedAt) return false;
  try {
    if (verifyTotp(decryptTotpSecret(factor.encryptedSecret), candidate)) return true;
  } catch {
    // A misconfigured encryption key must not turn into a 500 or a bypass.
    return false;
  }
  const normalised = normaliseRecoveryCode(candidate);
  if (!normalised) return false;
  const codes = await db.select({ id: twoFactorRecoveryCodes.id, codeHash: twoFactorRecoveryCodes.codeHash })
    .from(twoFactorRecoveryCodes)
    .where(and(eq(twoFactorRecoveryCodes.userId, userId), isNull(twoFactorRecoveryCodes.usedAt)));
  for (const code of codes) {
    if (!(await bcrypt.compare(normalised, code.codeHash))) continue;
    // Only one racing request can consume this row and authenticate.
    const consumed = await db.update(twoFactorRecoveryCodes).set({ usedAt: new Date() })
      .where(and(eq(twoFactorRecoveryCodes.id, code.id), isNull(twoFactorRecoveryCodes.usedAt)))
      .returning({ id: twoFactorRecoveryCodes.id });
    return consumed.length === 1;
  }
  return false;
}
