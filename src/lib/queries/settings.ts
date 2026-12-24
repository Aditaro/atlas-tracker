import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import type { AppTheme } from "@/lib/settings-shared";

export type UserPreferences = {
  theme: AppTheme;
  weekStartsOn: number;
};

/** Missing rows are intentional for existing installs; defaults are stable. */
export async function getUserPreferences(userId: string): Promise<UserPreferences> {
  const [row] = await db
    .select({
      theme: userPreferences.theme,
      weekStartsOn: userPreferences.weekStartsOn,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  return row ?? { theme: "system", weekStartsOn: 1 };
}
