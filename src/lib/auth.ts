import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { users } from "@/db/schema";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/** Cost 12 — a login happens roughly once a month here, so favour strength. */
const BCRYPT_ROUNDS = 12;

export function hashPassword(plain: string) {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

export type CurrentUser = {
  id: string;
  email: string;
  name: string | null;
  timezone: string;
  currency: string;
};

/**
 * Resolves the signed-in user, or null. `proxy.ts` already bounced requests
 * with no valid cookie, but that check is optimistic — this is the one that
 * actually decides, so never skip it in a page or route handler. Cached per request:
 * a page and its layout both ask, and the phone has one database connection to share.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session) return null;

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      timezone: users.timezone,
      currency: users.currency,
    })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);

  return user ?? null;
});

/** For pages: sends the visitor to the login screen instead of returning null. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
