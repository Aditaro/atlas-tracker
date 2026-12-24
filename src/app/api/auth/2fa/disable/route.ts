import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { twoFactorAuth } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { verifySecondFactor } from "@/lib/two-factor-auth";

const schema = z.object({ code: z.string().trim().min(6).max(32) });

/** Disabling a second factor requires a current second-factor proof as well. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter an authenticator or recovery code." }, { status: 400 });
  if (!(await verifySecondFactor(user.id, parsed.data.code))) {
    return NextResponse.json({ error: "That verification code did not work." }, { status: 401 });
  }
  await db.delete(twoFactorAuth).where(eq(twoFactorAuth.userId, user.id));
  return NextResponse.json({ ok: true });
}
