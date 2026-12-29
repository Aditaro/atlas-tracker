/** What the bill and investment routes accept. Apart from bills.ts, which Home loads: only the server needs zod for these. */
import { z } from "zod";
import { daysInMonth, isValidDateString } from "@/lib/dates";

export const billSchema = z
  .object({
    id: z.string().uuid().optional(),
    accountId: z.string().uuid(),
    categoryId: z.string().uuid().nullable().default(null),
    name: z.string().trim().min(1).max(100),
    kind: z.enum(["bill", "subscription", "sip", "salary"]).default("bill"),
    investmentId: z.string().uuid().nullable().default(null),
    amountMinor: z.number().int().positive().max(2_000_000_000),
    cadence: z.enum(["monthly", "yearly"]),
    dayOfMonth: z.number().int().min(1).max(31),
    monthOfYear: z.number().int().min(1).max(12).nullable().default(null),
  })
  .refine((v) => v.kind === "sip" || v.investmentId === null, { message: "Only a SIP adds to an investment", path: ["investmentId"] })
  .refine((v) => (v.cadence === "yearly") === (v.monthOfYear !== null), { message: "Yearly bills need a month; monthly ones don't", path: ["monthOfYear"] })
  .refine((v) => v.cadence === "monthly" || v.dayOfMonth <= daysInMonth(2024, v.monthOfYear!), { message: "That month doesn't have that many days", path: ["dayOfMonth"] });

export const investmentSchema = z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(100), kind: z.enum(["sip", "stock", "fund", "deposit", "other"]) });
export const entrySchema = z.object({
  id: z.string().uuid().optional(),
  date: z.string().refine(isValidDateString),
  kind: z.enum(["contribution", "valuation"]),
  amountMinor: z.number().int().min(-2_000_000_000).max(2_000_000_000),
  note: z.string().trim().max(200).nullable().default(null),
}).refine((v) => (v.kind === "contribution" ? v.amountMinor !== 0 : v.amountMinor >= 0), { message: "A contribution can't be zero; a value can't be negative", path: ["amountMinor"] });

/** "I put money in": out of the account and into the investment, as one thing. A name starts a new investment, or finds the one you have. */
export const investSchema = z.object({
  id: z.string().uuid(),
  date: z.string().refine(isValidDateString, "Use a real date"),
  amountMinor: z.number().int().positive().max(1_000_000_000),
  accountId: z.string().uuid(),
  investmentId: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100).optional(),
}).refine((v) => Boolean(v.investmentId) !== Boolean(v.name), { message: "Say which investment", path: ["name"] });
