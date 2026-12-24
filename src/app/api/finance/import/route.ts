import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, csvImports, transactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { normalisePayee, payeeCategoryLookup } from "@/lib/finance/import-categories";
import { newId } from "@/lib/ids";
import { ownedAccountIds } from "@/lib/queries/finance";

const importSchema = z.object({
  accountId: z.string().uuid(),
  filename: z.string().trim().min(1).max(200),
  rows: z
    .array(
      z.object({
        date: z.string().refine(isValidDateString),
        amountMinor: z.number().int().refine((n) => n !== 0 && Math.abs(n) <= 2_000_000_000),
        payee: z.string().max(200),
      }),
    )
    .min(1)
    .max(20_000),
});

/**
 * Import parsed statement rows into one of the user's accounts. Safe to repeat:
 * each row gets a hash of (date, amount, payee, nth identical row in the file),
 * and the unique (account, hash) index skips rows already imported — so
 * re-importing an overlapping statement adds only what is new, while two real
 * identical purchases on one day both land the first time. One transaction: it
 * is all in or all out.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const raw = await request.text();
  if (raw.length > 8_000_000) return NextResponse.json({ error: "File too big; split it by year" }, { status: 413 });
  const parsed = importSchema.safeParse((() => { try { return JSON.parse(raw); } catch { return null; } })());
  if (!parsed.success) return NextResponse.json({ error: "Check the file", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { accountId, filename, rows } = parsed.data;
  if (!(await ownedAccountIds(user.id, [accountId])).has(accountId)) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const payeeKey = sql<string>`lower(trim(${transactions.payee}))`;
  const payees = [...new Set(rows.map((r) => normalisePayee(r.payee)).filter(Boolean))];
  const matches = payees.length > 0 ? await db
    .selectDistinctOn([payeeKey, categories.kind], {
      payee: payeeKey,
      kind: categories.kind,
      categoryId: categories.id,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(
      eq(transactions.userId, user.id),
      eq(categories.userId, user.id),
      eq(categories.archived, false),
      inArray(categories.kind, ["expense", "income"]),
      isNull(transactions.transferGroupId),
      inArray(payeeKey, payees),
    ))
    .orderBy(payeeKey, categories.kind, desc(transactions.date), desc(transactions.createdAt), desc(transactions.id)) : [];
  const categoryFor = payeeCategoryLookup(matches);

  const seen = new Map<string, number>();
  const values = rows.map((r) => {
    const key = `${r.date}|${r.amountMinor}|${r.payee.toLowerCase()}`;
    const nth = (seen.get(key) ?? 0) + 1;
    seen.set(key, nth);
    return {
      id: newId(), userId: user.id, accountId, date: r.date, amountMinor: r.amountMinor,
      payee: r.payee || null, categoryId: categoryFor(r.payee, r.amountMinor), source: "csv" as const,
      importHash: createHash("sha256").update(`${key}|${nth}`).digest("hex").slice(0, 32),
    };
  });

  const { imported, categorised } = await db.transaction(async (tx) => {
    let count = 0;
    let categorised = 0;
    for (let i = 0; i < values.length; i += 500) {
      const done = await tx.insert(transactions).values(values.slice(i, i + 500))
        .onConflictDoNothing().returning({ id: transactions.id, categoryId: transactions.categoryId });
      count += done.length;
      categorised += done.filter((row) => row.categoryId !== null).length;
    }
    await tx.insert(csvImports).values({ userId: user.id, accountId, filename, rowCount: rows.length, importedCount: count, skippedCount: rows.length - count });
    return { imported: count, categorised };
  });
  return NextResponse.json({ imported, duplicates: rows.length - imported, categorised });
}
