import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { twoFactorAuth } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { encryptTotpSecret, generateTotpSecret, totpAuthUri } from "@/lib/two-factor";

/** Begin setup. The raw seed is returned exactly for this authenticated response. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const [existing] = await db.select({ verifiedAt: twoFactorAuth.verifiedAt }).from(twoFactorAuth)
    .where(eq(twoFactorAuth.userId, user.id)).limit(1);
  if (existing?.verifiedAt) return NextResponse.json({ error: "Two-factor authentication is already enabled." }, { status: 409 });
  try {
    const secret = generateTotpSecret();
    const encryptedSecret = encryptTotpSecret(secret);
    if (existing) {
      await db.update(twoFactorAuth).set({ encryptedSecret, verifiedAt: null, updatedAt: new Date() })
        .where(eq(twoFactorAuth.userId, user.id));
    } else {
      await db.insert(twoFactorAuth).values({ userId: user.id, encryptedSecret });
    }
    const issuer = process.env.APP_NAME || "Atlas";
    return NextResponse.json({ secret, uri: totpAuthUri({ secret, issuer, account: user.email }), issuer });
  } catch {
    return NextResponse.json({ error: "Two-factor setup is not configured. Add TOTP_ENCRYPTION_KEY on the server." }, { status: 503 });
  }
}
