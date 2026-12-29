import "server-only";

import { desc, eq, isNull, or } from "drizzle-orm";

import { db } from "@/db";
import { appLog, userPreferences } from "@/db/schema";
import type { AppTheme } from "@/lib/settings-shared";
import { isStory, type StoryId } from "@/lib/story/types";

export type UserPreferences = {
  theme: AppTheme;
  weekStartsOn: number;
  storageDays: number;
  /** The story whose look Atlas wears, or null for the plain one. */
  look: StoryId | null;
};

/** Missing rows are intentional for existing installs; defaults are stable. */
export async function getUserPreferences(userId: string): Promise<UserPreferences> {
  const [row] = await db
    .select({
      theme: userPreferences.theme,
      weekStartsOn: userPreferences.weekStartsOn,
      storageDays: userPreferences.storageDays,
      story: userPreferences.story,
      storyLook: userPreferences.storyLook,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  if (!row) return { theme: "system", weekStartsOn: 1, storageDays: 30, look: null };
  const { story, storyLook, ...rest } = row;
  return { ...rest, look: storyLook && isStory(story) ? story : null };
}

/** The latest logged errors: this person's, and those saved without knowing whose they were. */
export async function getRecentErrors(userId: string) {
  return db
    .select({
      id: appLog.id,
      area: appLog.area,
      message: appLog.message,
      digest: appLog.digest,
      createdAt: appLog.createdAt,
    })
    .from(appLog)
    .where(or(eq(appLog.userId, userId), isNull(appLog.userId)))
    .orderBy(desc(appLog.createdAt))
    .limit(50);
}
