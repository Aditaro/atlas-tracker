import { z } from "zod";
import { endOfMonth, isValidDateString, parseDateString, type DateString } from "@/lib/dates";
import { monthsToTarget, targetDate } from "@/lib/finance/budgets";
import type { Minor } from "@/lib/money";

const amount = z.number().int().positive().max(1_000_000_000);
const fields = {
  name: z.string().trim().min(1).max(100),
  priceMinor: amount,
  savedMinor: z.number().int().min(0).max(1_000_000_000),
  wantBy: z.string().refine(isValidDateString).nullable(),
  categoryId: z.string().uuid().nullable(),
  note: z.string().trim().max(500).nullable(),
};
export const wishSchema = z.object({ id: z.string().uuid(), ...fields, savedMinor: fields.savedMinor.default(0), wantBy: fields.wantBy.default(null), categoryId: fields.categoryId.default(null), note: fields.note.default(null) });
/** `first` moves it to the front of the queue. `wasMinor` is the saved amount the change was worked out from: if it has moved since, nothing is saved. */
export const wishPatchSchema = z.object({ ...fields, first: z.literal(true), wasMinor: fields.savedMinor }).partial().refine((v) => Object.keys(v).some((k) => k !== "wasMinor"));
export const wishBuySchema = z.object({ id: z.string().uuid(), accountId: z.string().uuid(), amountMinor: amount });

export type WishPlan = {
  /** Still to put aside for this one. */
  leftMinor: Minor;
  /** The end of the month it can be bought in; "now" when it is covered, null when no monthly amount is set. */
  buyBy: DateString | "now" | null;
  /** Only when it would come too late: what a month would get it there, counting everything ahead of it. "now" when no monthly amount can. */
  neededMinor: Minor | "now" | null;
};

/** One monthly amount fills the list from the top, so each thing waits for the ones before it. */
export function planWishes(wishes: readonly { priceMinor: Minor; savedMinor: Minor; wantBy: DateString | null }[], monthlyMinor: Minor | null, today: DateString): WishPlan[] {
  let queue = 0;
  return wishes.map((w) => {
    const leftMinor = Math.max(0, w.priceMinor - w.savedMinor);
    if (leftMinor === 0) return { leftMinor, buyBy: "now", neededMinor: null };
    queue += leftMinor;
    const months = monthsToTarget({ currentMinor: 0, targetMinor: queue, monthlyMinor: monthlyMinor ?? 0 });
    const buyBy = months === null ? null : targetDate(today, months);
    let neededMinor: WishPlan["neededMinor"] = null;
    if (w.wantBy && (buyBy === null || buyBy > w.wantBy)) {
      const a = parseDateString(today), b = parseDateString(w.wantBy);
      // Month ends from the next one up to the day it is wanted: the same ones `buyBy` counts.
      const monthEnds = (b.year - a.year) * 12 + b.month - a.month - (w.wantBy === endOfMonth(w.wantBy) ? 0 : 1);
      neededMinor = monthEnds > 0 ? Math.ceil(queue / monthEnds) : "now";
    }
    return { leftMinor, buyBy, neededMinor };
  });
}
