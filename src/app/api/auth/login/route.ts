import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/db";
import { twoFactorAuth, users } from "@/db/schema";
import { verifyPassword } from "@/lib/auth";
import { checkRateLimit, clearRateLimit } from "@/lib/rate-limit";
import { SESSION_COOKIE, TWO_FACTOR_PENDING_COOKIE, signSession, signTwoFactorPending, sessionCookieOptions, twoFactorPendingCookieOptions } from "@/lib/session";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

/**
 * A bcrypt hash of a throwaway value. When the email doesn't exist we still
 * run a comparison against this so a wrong email and a wrong password take
 * the same time — otherwise the response time tells an attacker which emails
 * are registered.
 */
const DUMMY_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEe.7WjhVfE9Qm0EJfFqLpxxxxxxxxxxxxx";

export async function POST(request: Request) {
  // This is a single-user deployment and no trusted proxy identity contract
  // exists. Never use client-supplied forwarding headers as a limiter key:
  // varying x-forwarded-for would otherwise bypass the limit.
  const rateKey = "local";

  const limit = checkRateLimit(rateKey);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Try again shortly." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { email, password } = parsed.data;

  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);

  const ok = user
    ? await verifyPassword(password, user.passwordHash)
    : await bcrypt.compare(password, DUMMY_HASH).then(() => false);

  if (!ok || !user) {
    // Deliberately does not say which of the two was wrong.
    return NextResponse.json(
      { error: "That email and password don't match." },
      { status: 401 },
    );
  }

  // A correct password clears the counter so normal use is never throttled.
  clearRateLimit(rateKey);

  const [factor] = await db.select({ verifiedAt: twoFactorAuth.verifiedAt }).from(twoFactorAuth)
    .where(eq(twoFactorAuth.userId, user.id)).limit(1);
  if (factor?.verifiedAt) {
    const response = NextResponse.json({ requiresTwoFactor: true });
    response.cookies.set(TWO_FACTOR_PENDING_COOKIE, await signTwoFactorPending({ userId: user.id }), twoFactorPendingCookieOptions);
    response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, await signSession({ userId: user.id }), sessionCookieOptions);
  response.cookies.delete(TWO_FACTOR_PENDING_COOKIE);
  return response;
}
