import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/db";
import { twoFactorAuth, twoFactorRecoveryCodes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { decryptTotpSecret, generateRecoveryCodes, normaliseRecoveryCode, verifyTotp } from "@/lib/two-factor";
import { newId } from "@/lib/ids";

const schema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the six-digit authenticator code") });

/** Confirm the authenticator once, then issue single-use recovery codes. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter the six-digit authenticator code." }, { status: 400 });
  const [factor] = await db.select({ encryptedSecret: twoFactorAuth.encryptedSecret, verifiedAt: twoFactorAuth.verifiedAt })
    .from(twoFactorAuth).where(eq(twoFactorAuth.userId, user.id)).limit(1);
  if (!factor) return NextResponse.json({ error: "Start setup first." }, { status: 409 });
  if (factor.verifiedAt) return NextResponse.json({ error: "Two-factor authentication is already enabled." }, { status: 409 });
  try {
    if (!verifyTotp(decryptTotpSecret(factor.encryptedSecret), parsed.data.code)) {
      return NextResponse.json({ error: "That authenticator code did not work." }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "The server cannot read this setup. Start again after checking its encryption key." }, { status: 503 });
  }
  const recoveryCodes = generateRecoveryCodes();
  const hashes = await Promise.all(recoveryCodes.map((code) => bcrypt.hash(normaliseRecoveryCode(code), 12)));
  const confirmed = await db.transaction(async (tx) => {
    const changed = await tx.update(twoFactorAuth).set({ verifiedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(twoFactorAuth.userId, user.id), isNull(twoFactorAuth.verifiedAt)))
      .returning({ userId: twoFactorAuth.userId });
    if (changed.length !== 1) return false;
    await tx.delete(twoFactorRecoveryCodes).where(eq(twoFactorRecoveryCodes.userId, user.id));
    await tx.insert(twoFactorRecoveryCodes).values(hashes.map((codeHash) => ({ id: newId(), userId: user.id, codeHash })));
    return true;
  });
  if (!confirmed) return NextResponse.json({ error: "This setup is no longer pending." }, { status: 409 });
  return NextResponse.json({ recoveryCodes });
}
