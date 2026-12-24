import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { verifySecondFactor } from "@/lib/two-factor-auth";
import { SESSION_COOKIE, TWO_FACTOR_PENDING_COOKIE, sessionCookieOptions, signSession, verifyTwoFactorPending } from "@/lib/session";
import { checkRateLimit, clearRateLimit } from "@/lib/rate-limit";

const schema = z.object({ code: z.string().trim().min(6).max(32) });

export async function POST(request: Request) {
  const pending = await verifyTwoFactorPending((await cookies()).get(TWO_FACTOR_PENDING_COOKIE)?.value);
  if (!pending) return NextResponse.json({ error: "Your sign-in check expired. Enter your password again." }, { status: 401 });
  const limit = checkRateLimit(`two-factor:${pending.userId}`);
  if (!limit.allowed) return NextResponse.json({ error: "Too many verification attempts. Try again shortly." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter your six-digit code or recovery code." }, { status: 400 });
  if (!(await verifySecondFactor(pending.userId, parsed.data.code))) {
    return NextResponse.json({ error: "That verification code did not work." }, { status: 401 });
  }
  clearRateLimit(`two-factor:${pending.userId}`);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, await signSession({ userId: pending.userId }), sessionCookieOptions);
  response.cookies.delete(TWO_FACTOR_PENDING_COOKIE);
  return response;
}
