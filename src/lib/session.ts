import { SignJWT, jwtVerify } from "jose";

/**
 * Session tokens. Kept free of any database or Node-only import so that
 * `proxy.ts` — which runs on the edge runtime — can verify a token too.
 */

export const SESSION_COOKIE = "lt_session";
export const TWO_FACTOR_PENDING_COOKIE = "lt_2fa_pending";

/** Long-lived on purpose: this is a personal app you open every day. */
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const TWO_FACTOR_PENDING_MAX_AGE_SECONDS = 60 * 10;

export type SessionPayload = { userId: string };
type PendingTwoFactorPayload = SessionPayload & { purpose: "two_factor" };

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value) {
    throw new Error(
      "SESSION_SECRET is not set — generate one with `openssl rand -base64 32`",
    );
  }
  return new TextEncoder().encode(value);
}

export async function signSession(payload: SessionPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secret());
}

/** A password has passed, but this short token never grants app access itself. */
export async function signTwoFactorPending(payload: SessionPayload) {
  return new SignJWT({ ...payload, purpose: "two_factor" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${TWO_FACTOR_PENDING_MAX_AGE_SECONDS}s`)
    .sign(secret());
}

/** Returns null for any invalid, expired or tampered token — never throws. */
export async function verifySession(
  token: string | undefined,
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    // A short-lived password-passed token is deliberately not an app session.
    // Reject it even if it is copied into the regular cookie name.
    return typeof payload.userId === "string" && payload.purpose === undefined
      ? { userId: payload.userId }
      : null;
  } catch {
    return null;
  }
}

export async function verifyTwoFactorPending(token: string | undefined): Promise<PendingTwoFactorPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.userId === "string" && payload.purpose === "two_factor"
      ? { userId: payload.userId, purpose: "two_factor" }
      : null;
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  maxAge: MAX_AGE_SECONDS,
  // Set only in production: on a server the app is served over HTTPS via
  // `tailscale serve`, but local development runs on plain http://localhost.
  secure: process.env.NODE_ENV === "production",
} as const;

export const twoFactorPendingCookieOptions = {
  ...sessionCookieOptions,
  maxAge: TWO_FACTOR_PENDING_MAX_AGE_SECONDS,
} as const;
