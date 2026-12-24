import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goalLinks } from "@/db/schema";
import type { sourceTypeEnum } from "@/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type SourceType = (typeof sourceTypeEnum.enumValues)[number];

/**
 * Drop goal links that point at a row the caller has just deleted. goal_links
 * has no foreign key to its source, so nothing else would remove them. Callers
 * only pass an id they have already deleted as the owner, so no user filter is needed here.
 */
export async function forgetSource(tx: Tx, type: SourceType, id: string) {
  await tx.delete(goalLinks).where(and(eq(goalLinks.sourceType, type), eq(goalLinks.sourceId, id)));
}
