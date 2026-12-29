import "server-only";

import { and, desc, eq, getTableColumns, inArray } from "drizzle-orm";
import { db } from "@/db";
import { listItems, lists } from "@/db/schema";

/** The one place that says whose item it is: it must be in this list, and the list must be this person's. */
export const itemOf = (userId: string, listId: string, itemId?: string) =>
  and(itemId ? eq(listItems.id, itemId) : undefined, eq(listItems.listId, listId), inArray(listItems.listId, db.select({ id: lists.id }).from(lists).where(eq(lists.userId, userId))));

/** Every list, the last one added to first, with how much is in it, its newest four pictures and its newest three names. */
export async function getLists(userId: string) {
  const [rows, items] = await Promise.all([
    db.select({ id: lists.id, name: lists.name }).from(lists).where(eq(lists.userId, userId)).orderBy(desc(lists.updatedAt), desc(lists.id)),
    db.select({ listId: listItems.listId, fileId: listItems.fileId, title: listItems.title }).from(listItems).innerJoin(lists, eq(lists.id, listItems.listId))
      .where(eq(lists.userId, userId)).orderBy(desc(listItems.createdAt), desc(listItems.id)),
  ]);
  return rows.map((list) => {
    const its = items.filter((item) => item.listId === list.id);
    return { ...list, count: its.length, pictures: its.flatMap((item) => item.fileId ?? []).slice(0, 4), names: its.slice(0, 3).map((item) => item.title) };
  });
}

export async function getList(userId: string, id: string) {
  const [list] = await db.select({ id: lists.id, name: lists.name }).from(lists).where(and(eq(lists.id, id), eq(lists.userId, userId))).limit(1);
  return list ?? null;
}

/** Newest first. */
export const getListItems = (userId: string, listId: string) =>
  db.select(getTableColumns(listItems)).from(listItems).where(itemOf(userId, listId)).orderBy(desc(listItems.createdAt), desc(listItems.id));

export async function getListItem(userId: string, listId: string, itemId: string) {
  const [item] = await db.select(getTableColumns(listItems)).from(listItems).where(itemOf(userId, listId, itemId)).limit(1);
  return item ?? null;
}
