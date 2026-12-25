/**
 * Seeds ~6 months of coherent demo data for the signed-in user.
 *
 *   npm run db:seed
 *
 * Three properties this script is written to hold:
 *
 *  1. IDEMPOTENT — every run deletes the user's existing rows (in FK order)
 *     before inserting, so re-running produces the same database, not a second
 *     copy of everything.
 *  2. DETERMINISTIC — all randomness comes from a mulberry32 PRNG seeded from a
 *     constant, so screenshots and tests don't shift under you. Dates are
 *     generated relative to *today*, so the window is always "the last 6
 *     months"; only the calendar the data hangs on moves, never its shape.
 *  3. COHERENT — the modules agree with each other. Habit logs for the gym
 *     habit fall on days a workout exists; XP events exist for exactly the
 *     habit logs, tasks, workouts, notes and challenge days that earned them;
 *     goals point at sources whose real numbers produce the on-track /
 *     behind / achieved states the UI needs to render.
 *
 * Connection handling mirrors scripts/migrate.ts: its own `max: 1` client
 * rather than importing src/db, because this script is short-lived and a pool
 * would only delay exit.
 *
 * It never creates a user — run `npm run user:create` first.
 */
import "dotenv/config";

import { eq, isNull, sql as raw } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as s from "../src/db/schema";
import {
  type DateString,
  addDays,
  dayOfWeek,
  diffDays,
  eachDay,
  formatCivil,
  parseDateString,
  todayLocal,
} from "../src/lib/dates";
import { newId } from "../src/lib/ids";
import type { HabitSchedule } from "../src/lib/streaks";
import { type Difficulty, progressToNextLevel, xpForAction } from "../src/lib/xp";

/**
 * Amounts throughout this file are written at a "unit" magnitude that reads
 * naturally while editing. This scales them into INR territory on the way to
 * the database, where a salary is lakhs rather than thousands — without it the
 * lakh/crore grouping in formatMoney is never exercised by the sample data.
 */
const MONEY_SCALE = 100;
const money = (units: number) => Math.round(units * MONEY_SCALE);

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error(
    "DATABASE_URL is not set. Copy .env.example to .env and start Postgres with `npm run db:up`.",
  );
  process.exit(1);
}

/* ------------------------------------------------------------------- prng */

/** The one knob that changes every generated number. Keep it constant. */
const SEED = 0x5eed1e55;

/** mulberry32 — 32 bits of state, no dependency, identical on every platform. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a. Used both to derive per-section seeds and for CSV import hashes. */
function hashNum(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hashHex(input: string): string {
  return hashNum(input).toString(16).padStart(8, "0");
}

type Rng = {
  next: () => number;
  int: (min: number, max: number) => number;
  chance: (p: number) => boolean;
  pick: <T>(items: readonly T[]) => T;
  /** Realistic-looking price in minor units — never a round number of pounds. */
  price: (minPounds: number, maxPounds: number) => number;
  /** Uniform float in [min, max), rounded to `decimals`. */
  float: (min: number, max: number, decimals?: number) => number;
};

const PENCE_ENDINGS = [99, 49, 95, 89, 25, 75, 45, 15, 60, 35, 79, 29, 55, 65, 5];

/**
 * A generator per section, seeded from the section name. Editing one section
 * therefore cannot shift the numbers in another one.
 */
function rngFor(label: string): Rng {
  const next = mulberry32((hashNum(label) ^ SEED) >>> 0);
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    chance: (p) => next() < p,
    pick: <T,>(items: readonly T[]) => items[int(0, items.length - 1)],
    price: (minPounds, maxPounds) =>
      int(minPounds, maxPounds) * 100 + PENCE_ENDINGS[int(0, PENCE_ENDINGS.length - 1)],
    float: (min, max, decimals = 1) => {
      const f = 10 ** decimals;
      return Math.round((min + next() * (max - min)) * f) / f;
    },
  };
}

/* -------------------------------------------------------------- date utils */

/** An instant on a calendar day. Built in UTC so the row never drifts a day. */
function at(date: DateString, hour = 12, minute = 0): Date {
  const { year, month, day } = parseDateString(date);
  return new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
}

/** First day of the month `monthsBack` before the month containing `date`. */
function startOfMonth(date: DateString, monthsBack = 0): DateString {
  const { year, month } = parseDateString(date);
  const index = year * 12 + (month - 1) - monthsBack;
  return formatCivil({ year: Math.floor(index / 12), month: (index % 12) + 1, day: 1 });
}

function dayOfMonth(date: DateString): number {
  return parseDateString(date).day;
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/* ------------------------------------------------------------- the window */

const TODAY = todayLocal();
const DAYS = 182; // ~6 months, inclusive of today
const START = addDays(TODAY, -(DAYS - 1));
const ALL_DAYS = eachDay(START, TODAY);

/* --------------------------------------------------------- insert plumbing */

const summary: Array<[string, number]> = [];

/**
 * Inserts in batches so a 3,000-row table can't blow past Postgres' 65,535
 * bind-parameter ceiling, and records the count for the closing summary.
 */
async function insertChunked<R>(
  label: string,
  rows: readonly R[],
  insert: (batch: R[]) => Promise<unknown>,
  size = 300,
): Promise<void> {
  for (let i = 0; i < rows.length; i += size) {
    const batch = rows.slice(i, i + size);
    if (batch.length > 0) await insert(batch as R[]);
  }
  summary.push([label, rows.length]);
}

/* ================================================================== main == */

async function main(url: string) {
  const client = postgres(url, {
    max: 1,
    onnotice: () => {},
    // Same override as src/db/index.ts: day-granular `date` columns stay plain
    // "YYYY-MM-DD" strings instead of being reinterpreted in the process tz.
    types: {
      date: {
        to: 1082,
        from: [1082],
        serialize: (v: string) => v,
        parse: (v: string) => v,
      },
    },
  });
  const db = drizzle(client, { schema: s, casing: "snake_case" });

  try {
    /* ------------------------------------------------------------- user -- */

    const [user] = await db
      .select({
        id: s.users.id,
        email: s.users.email,
        currency: s.users.currency,
      })
      .from(s.users)
      .orderBy(s.users.createdAt)
      .limit(1);

    if (!user) {
      console.error("No user found — nothing to seed against.");
      console.error("Create your account first:\n\n  npm run user:create\n");
      await client.end();
      process.exit(1);
      return;
    }

    const userId = user.id;
    console.log(`Seeding ${DAYS} days (${START} → ${TODAY}) for ${user.email}.`);

    /* ----------------------------------------------------------- delete -- */
    // Children come out with their parents via ON DELETE CASCADE; only the
    // roots need naming, in an order that never orphans a foreign key.

    console.log("Clearing existing rows for this user …");
    await db.delete(s.insights).where(eq(s.insights.userId, userId));
    await db.delete(s.xpEvents).where(eq(s.xpEvents.userId, userId));
    await db.delete(s.userAchievements).where(eq(s.userAchievements.userId, userId));
    await db.delete(s.goals).where(eq(s.goals.userId, userId)); // → goal_links
    await db.delete(s.challenges).where(eq(s.challenges.userId, userId)); // → attempts → days → rule logs, rules
    await db.delete(s.events).where(eq(s.events.userId, userId));
    await db.delete(s.metricSeries).where(eq(s.metricSeries.userId, userId)); // → metric_points
    await db.delete(s.planOverrides).where(eq(s.planOverrides.userId, userId));
    await db.delete(s.routineSchedule).where(eq(s.routineSchedule.userId, userId));
    await db.delete(s.nutritionTargets).where(eq(s.nutritionTargets.userId, userId));
    await db.delete(s.foods).where(eq(s.foods.userId, userId)); // → food_entries
    await db.delete(s.personalRecords).where(eq(s.personalRecords.userId, userId));
    await db.delete(s.workouts).where(eq(s.workouts.userId, userId)); // → workout_exercises → workout_sets
    await db.delete(s.routines).where(eq(s.routines.userId, userId)); // → routine_exercises
    await db.delete(s.exercises).where(eq(s.exercises.userId, userId)); // custom only; built-ins have user_id NULL
    await db.delete(s.notes).where(eq(s.notes.userId, userId)); // → note_links
    await db.delete(s.tasks).where(eq(s.tasks.userId, userId));
    await db.delete(s.projects).where(eq(s.projects.userId, userId));
    await db.delete(s.habits).where(eq(s.habits.userId, userId)); // → habit_logs
    await db.delete(s.csvImports).where(eq(s.csvImports.userId, userId));
    await db.delete(s.budgets).where(eq(s.budgets.userId, userId));
    await db.delete(s.transactions).where(eq(s.transactions.userId, userId));
    await db.delete(s.categories).where(eq(s.categories.userId, userId));
    await db.delete(s.accounts).where(eq(s.accounts.userId, userId));
    await db.delete(s.tags).where(eq(s.tags.userId, userId)); // → taggings

    /* ============================================================ finance = */

    const rngFin = rngFor("finance");

    const accountIds = {
      current: newId(),
      savings: newId(),
      credit: newId(),
      cash: newId(),
    };

    await insertChunked(
      "accounts",
      [
        {
          id: accountIds.current,
          userId,
          name: "HDFC Savings",
          type: "checking" as const,
          openingBalanceMinor: money(127_643),
          icon: "wallet",
          color: "#f43f5e",
          sort: 0,
          // Backdated to the start of the seeded history, like every other
          // domain row here — an account whose own createdAt postdates its
          // transactions can't happen in real use, and a Stats "vs 6 months
          // ago" comparison excludes any account that looks that way.
          createdAt: at(START, 9, 0),
        },
        {
          id: accountIds.savings,
          userId,
          name: "ICICI Emergency Fund",
          type: "savings" as const,
          openingBalanceMinor: money(386_412),
          icon: "piggy-bank",
          color: "#0ea5e9",
          sort: 1,
          createdAt: at(START, 9, 0),
        },
        {
          id: accountIds.credit,
          userId,
          name: "HDFC Regalia Credit",
          type: "credit_card" as const,
          openingBalanceMinor: money(-18_742),
          icon: "credit-card",
          color: "#a855f7",
          sort: 2,
          createdAt: at(START, 9, 0),
        },
        {
          id: accountIds.cash,
          userId,
          name: "Cash Wallet",
          type: "cash" as const,
          openingBalanceMinor: money(4_215),
          icon: "banknote",
          color: "#22c55e",
          sort: 3,
          createdAt: at(START, 9, 0),
        },
      ],
      (batch) =>
        db.insert(s.accounts).values(
          // Inherit the user's currency rather than the column default.
          batch.map((a) => ({ ...a, currency: user.currency })),
        ),
    );

    /* Category tree — parents first so children can reference them. */
    type CatSpec = { key: string; name: string; kind: "income" | "expense" | "transfer"; icon: string; color: string; children?: Array<[string, string, string]> };
    const catTree: CatSpec[] = [
      {
        key: "income",
        name: "Income",
        kind: "income",
        icon: "trending-up",
        color: "#22c55e",
        children: [
          ["salary", "Salary", "briefcase"],
          ["freelance", "Freelance", "laptop"],
          ["interest", "Interest", "percent"],
        ],
      },
      {
        key: "housing",
        name: "Housing",
        kind: "expense",
        icon: "home",
        color: "#6366f1",
        children: [
          ["rent", "Rent", "key"],
          ["energy", "Energy", "zap"],
          ["water", "Water", "droplet"],
          ["council_tax", "Council Tax", "landmark"],
          ["broadband", "Broadband", "wifi"],
        ],
      },
      {
        key: "food",
        name: "Food",
        kind: "expense",
        icon: "utensils",
        color: "#f97316",
        children: [
          ["groceries", "Groceries", "shopping-basket"],
          ["eating_out", "Eating Out", "pizza"],
          ["coffee", "Coffee", "coffee"],
        ],
      },
      {
        key: "transport",
        name: "Transport",
        kind: "expense",
        icon: "train-front",
        color: "#0ea5e9",
        children: [
          ["rail", "Rail & Tube", "train-track"],
          ["taxi", "Taxis", "car-taxi-front"],
          ["cycling", "Cycling", "bike"],
        ],
      },
      {
        key: "subscriptions",
        name: "Subscriptions",
        kind: "expense",
        icon: "repeat",
        color: "#a855f7",
        children: [
          ["streaming", "Streaming", "clapperboard"],
          ["software", "Software", "terminal"],
          ["gym", "Gym", "dumbbell"],
          ["phone", "Phone", "smartphone"],
        ],
      },
      {
        key: "health",
        name: "Health",
        kind: "expense",
        icon: "heart-pulse",
        color: "#ef4444",
        children: [
          ["pharmacy", "Pharmacy", "pill"],
          ["physio", "Physio", "activity"],
        ],
      },
      {
        key: "fun",
        name: "Fun",
        kind: "expense",
        icon: "sparkles",
        color: "#eab308",
        children: [
          ["books", "Books", "book-open"],
          ["events", "Events & Cinema", "ticket"],
          ["clothes", "Clothes", "shirt"],
        ],
      },
      { key: "transfer", name: "Transfer", kind: "transfer", icon: "arrow-left-right", color: "#64748b" },
    ];

    const catId: Record<string, string> = {};
    const categoryRows: (typeof s.categories.$inferInsert)[] = [];
    let catSort = 0;
    for (const parent of catTree) {
      catId[parent.key] = newId();
      categoryRows.push({
        id: catId[parent.key],
        userId,
        name: parent.name,
        kind: parent.kind,
        icon: parent.icon,
        color: parent.color,
        sort: catSort++,
      });
      for (const [key, name, icon] of parent.children ?? []) {
        catId[key] = newId();
        categoryRows.push({
          id: catId[key],
          userId,
          name,
          parentId: catId[parent.key],
          kind: parent.kind,
          icon,
          color: parent.color,
          sort: catSort++,
        });
      }
    }
    await insertChunked("categories", categoryRows, (b) => db.insert(s.categories).values(b));

    /* Transactions — the rhythm of a real month. */
    const txRows: (typeof s.transactions.$inferInsert)[] = [];

    function tx(opts: {
      date: DateString;
      accountId: string;
      amountMinor: number;
      payee: string;
      categoryKey?: string;
      note?: string;
      source?: "manual" | "csv" | "recurring";
      transferGroupId?: string;
    }): void {
      txRows.push({
        id: newId(),
        userId,
        accountId: opts.accountId,
        date: opts.date,
        amountMinor: money(opts.amountMinor),
        payee: opts.payee,
        categoryId: opts.categoryKey ? catId[opts.categoryKey] : null,
        note: opts.note ?? null,
        transferGroupId: opts.transferGroupId ?? null,
        source: opts.source ?? "manual",
        // Anything older than a few days has settled.
        cleared: diffDays(TODAY, opts.date) > 3,
        createdAt: at(opts.date, 21, 5),
        updatedAt: at(opts.date, 21, 5),
      });
    }

    const GROCERS = ["Tesco Metro", "Sainsbury's Local", "Lidl", "Aldi", "Waitrose"];
    const CAFES = ["Pret A Manger", "Grind Shoreditch", "Blank Street", "Costa", "Kaffeine"];
    const RESTAURANTS = [
      "Dishoom",
      "Franco Manca",
      "Wagamama",
      "Bao Soho",
      "Honest Burgers",
      "Deliveroo",
      "The Eagle",
      "Padella",
    ];
    const SHOPS = ["Uniqlo", "Muji", "Decathlon", "IKEA", "John Lewis"];

    for (const date of ALL_DAYS) {
      const dom = dayOfMonth(date);
      const dow = dayOfWeek(date); // 0 = Sunday
      const monthIndex = Math.floor(diffDays(date, START) / 30);

      // ---- fixed monthly rhythm
      if (dom === 28) {
        tx({
          date,
          accountId: accountIds.current,
          amountMinor: 298_744,
          payee: "ACME TECH PVT LTD SALARY",
          categoryKey: "salary",
          source: "recurring",
          note: "Monthly salary",
        });
      }
      if (dom === 1) {
        tx({
          date,
          accountId: accountIds.current,
          amountMinor: -124_500,
          payee: "Ravenscourt Lettings",
          categoryKey: "rent",
          source: "recurring",
        });
      }
      if (dom === 5) {
        tx({
          date,
          accountId: accountIds.current,
          amountMinor: -14_213,
          payee: "Hackney Council",
          categoryKey: "council_tax",
          source: "recurring",
        });
      }
      if (dom === 9) {
        tx({
          date,
          accountId: accountIds.current,
          amountMinor: -3_199,
          payee: "Hyperoptic",
          categoryKey: "broadband",
          source: "recurring",
        });
      }
      if (dom === 12) {
        // Energy is seasonal: colder months earlier in the window cost more.
        const seasonal = 11_400 - monthIndex * 620;
        tx({
          date,
          accountId: accountIds.current,
          amountMinor: -(seasonal + rngFin.int(-870, 940)),
          payee: "Octopus Energy",
          categoryKey: "energy",
          source: "recurring",
        });
      }
      if (dom === 18) {
        tx({
          date,
          accountId: accountIds.current,
          amountMinor: -3_468,
          payee: "Thames Water",
          categoryKey: "water",
          source: "recurring",
        });
      }
      if (dom === 22) {
        tx({
          date,
          accountId: accountIds.current,
          amountMinor: -1_799,
          payee: "iD Mobile",
          categoryKey: "phone",
          source: "recurring",
        });
      }

      // ---- subscriptions, each on its own fixed date
      if (dom === 3)
        tx({ date, accountId: accountIds.current, amountMinor: -299, payee: "Apple iCloud+", categoryKey: "software", source: "recurring" });
      if (dom === 2)
        tx({ date, accountId: accountIds.credit, amountMinor: -2_799, payee: "PureGym", categoryKey: "gym", source: "recurring" });
      if (dom === 6)
        tx({ date, accountId: accountIds.current, amountMinor: -1_099, payee: "Netflix", categoryKey: "streaming", source: "recurring" });
      if (dom === 14)
        tx({ date, accountId: accountIds.current, amountMinor: -1_199, payee: "Spotify", categoryKey: "streaming", source: "recurring" });
      if (dom === 19)
        tx({ date, accountId: accountIds.credit, amountMinor: -1_000, payee: "GitHub Copilot", categoryKey: "software", source: "recurring" });
      if (dom === 24)
        tx({ date, accountId: accountIds.current, amountMinor: -899, payee: "Amazon Prime", categoryKey: "streaming", source: "recurring" });

      // ---- transfers (two legs, one transfer_group_id, sums to zero)
      if (dom === 29) {
        const group = newId();
        tx({ date, accountId: accountIds.current, amountMinor: -50_000, payee: "To Rainy Day", categoryKey: "transfer", transferGroupId: group, note: "Monthly savings transfer" });
        tx({ date, accountId: accountIds.savings, amountMinor: 50_000, payee: "From HDFC Savings", categoryKey: "transfer", transferGroupId: group, note: "Monthly savings transfer" });
      }
      if (dom === 27) {
        const group = newId();
        const payment = rngFin.price(120, 380);
        tx({ date, accountId: accountIds.current, amountMinor: -payment, payee: "Amex payment", categoryKey: "transfer", transferGroupId: group });
        tx({ date, accountId: accountIds.credit, amountMinor: payment, payee: "Payment received — thank you", categoryKey: "transfer", transferGroupId: group });
      }
      if (dom === 15) {
        const group = newId();
        tx({ date, accountId: accountIds.current, amountMinor: -4_000, payee: "Cash withdrawal", categoryKey: "transfer", transferGroupId: group });
        tx({ date, accountId: accountIds.cash, amountMinor: 4_000, payee: "ATM — Indiranagar", categoryKey: "transfer", transferGroupId: group });
      }

      // ---- weekly groceries, with a midweek top-up
      if (dow === 6) {
        tx({ date, accountId: accountIds.current, amountMinor: -rngFin.price(32, 68), payee: rngFin.pick(GROCERS), categoryKey: "groceries" });
      }
      if (dow === 3 && rngFin.chance(0.55)) {
        tx({ date, accountId: accountIds.current, amountMinor: -rngFin.price(8, 24), payee: rngFin.pick(GROCERS), categoryKey: "groceries" });
      }

      // ---- scattered day-to-day spending
      if (dow >= 1 && dow <= 5 && rngFin.chance(0.55)) {
        tx({ date, accountId: accountIds.current, amountMinor: -(rngFin.int(2, 4) * 100 + rngFin.pick(PENCE_ENDINGS)), payee: rngFin.pick(CAFES), categoryKey: "coffee" });
      }
      const eatingOutChance = dow === 5 || dow === 6 ? 0.5 : 0.22;
      if (rngFin.chance(eatingOutChance)) {
        tx({ date, accountId: rngFin.chance(0.3) ? accountIds.credit : accountIds.current, amountMinor: -rngFin.price(11, 48), payee: rngFin.pick(RESTAURANTS), categoryKey: "eating_out" });
      }
      if (dow >= 1 && dow <= 5 && rngFin.chance(0.6)) {
        tx({ date, accountId: accountIds.current, amountMinor: -(rngFin.int(2, 16) * 100 + rngFin.pick(PENCE_ENDINGS)), payee: "TFL Travel Charge", categoryKey: "rail" });
      }
      if (rngFin.chance(0.07)) {
        tx({ date, accountId: accountIds.current, amountMinor: -rngFin.price(7, 26), payee: rngFin.chance(0.5) ? "Uber" : "Bolt", categoryKey: "taxi" });
      }
      if (rngFin.chance(0.06)) {
        tx({ date, accountId: accountIds.cash, amountMinor: -(rngFin.int(3, 14) * 100 + rngFin.pick(PENCE_ENDINGS)), payee: rngFin.pick(["Broadway Market", "Barber", "Newsagent", "Bakery"]), categoryKey: "groceries" });
      }
      if (rngFin.chance(0.05)) {
        tx({ date, accountId: accountIds.credit, amountMinor: -rngFin.price(18, 145), payee: rngFin.pick(SHOPS), categoryKey: "clothes" });
      }
      if (rngFin.chance(0.035)) {
        tx({ date, accountId: accountIds.current, amountMinor: -rngFin.price(9, 32), payee: rngFin.pick(["Waterstones", "Foyles", "Blackwell's"]), categoryKey: "books" });
      }
      if (rngFin.chance(0.03)) {
        tx({ date, accountId: accountIds.current, amountMinor: -rngFin.price(12, 58), payee: rngFin.pick(["Curzon Cinema", "Rio Cinema", "Dice.fm", "Barbican"]), categoryKey: "events" });
      }
      if (rngFin.chance(0.02)) {
        tx({ date, accountId: accountIds.current, amountMinor: -rngFin.price(6, 19), payee: "Boots", categoryKey: "pharmacy" });
      }
      if (rngFin.chance(0.012)) {
        tx({ date, accountId: accountIds.current, amountMinor: -rngFin.price(45, 65), payee: "Hackney Physio", categoryKey: "physio" });
      }
      if (rngFin.chance(0.02)) {
        tx({ date, accountId: accountIds.current, amountMinor: rngFin.price(180, 640), payee: "Freelance invoice", categoryKey: "freelance" });
      }
      if (dom === 30 && rngFin.chance(0.9)) {
        tx({ date, accountId: accountIds.savings, amountMinor: rngFin.int(180, 640), payee: "Interest", categoryKey: "interest", source: "recurring" });
      }
    }

    /**
     * One month of the current account is marked as having arrived by CSV, so
     * the import screen and the dedupe path have real rows to look at.
     * `import_hash` is unique per (account, hash) — the trailing sequence
     * number is what a real importer adds to distinguish two identical rows on
     * the same day.
     */
    const csvFrom = addDays(TODAY, -150);
    const csvTo = addDays(TODAY, -121);
    let csvSeq = 0;
    for (const row of txRows) {
      if (row.accountId !== accountIds.current) continue;
      if (row.transferGroupId) continue;
      if (row.date! < csvFrom || row.date! > csvTo) continue;
      row.source = "csv";
      row.importHash = hashHex(
        `${row.accountId}|${row.date}|${row.amountMinor}|${row.payee}|${csvSeq++}`,
      );
    }

    await insertChunked("transactions", txRows, (b) => db.insert(s.transactions).values(b));

    await insertChunked(
      "csv_imports",
      [
        {
          id: newId(),
          userId,
          accountId: accountIds.current,
          filename: `monzo-statement-${csvFrom}-to-${csvTo}.csv`,
          mappingJson: {
            date: "Date",
            amount: "Amount",
            payee: "Description",
            note: "Notes and #tags",
            dateFormat: "dd/MM/yyyy",
          },
          rowCount: csvSeq + 4,
          importedCount: csvSeq,
          skippedCount: 4,
          importedAt: at(csvTo, 19, 40),
        },
      ],
      (b) => db.insert(s.csvImports).values(b),
    );

    const budgetRows: (typeof s.budgets.$inferInsert)[] = [];
    for (let m = 0; m < 3; m++) {
      const startsOn = startOfMonth(TODAY, m);
      const endsOn = addDays(startOfMonth(TODAY, m - 1), -1);
      for (const [key, amount] of [
        ["groceries", 32_000],
        ["eating_out", 18_000],
        ["transport", 12_000],
        ["subscriptions", 9_000],
      ] as const) {
        budgetRows.push({
          id: newId(),
          userId,
          categoryId: catId[key],
          period: "monthly",
          amountMinor: amount,
          startsOn,
          endsOn,
        });
      }
    }
    budgetRows.push({
      id: newId(),
      userId,
      categoryId: catId.coffee,
      period: "weekly",
      amountMinor: 1_500,
      startsOn: startOfMonth(TODAY, 2),
    });
    await insertChunked("budgets", budgetRows, (b) => db.insert(s.budgets).values(b));

    /* ============================================================ fitness = */

    const rngFit = rngFor("fitness");

    /**
     * The built-in catalogue carries `user_id IS NULL` (see the schema
     * comment), and `exercises_builtin_name_uq` — a unique index on `name`
     * PARTIAL on `user_id IS NULL` — is what keeps it single-copy. (The older
     * `exercises_user_name_uq` on (user_id, name) does not: Postgres treats
     * NULLs as distinct, so it would accept the whole catalogue twice and
     * `onConflictDoNothing` would never fire. That is why the partial index
     * exists.) Rather than deleting global rows another user's history might
     * reference, we look them up by name and insert only what is missing.
     *
     * Most of these now also exist in the imported catalogue
     * (`npm run db:exercises`), which ADOPTS a matching hand-written row —
     * keeping its id and filling in the muscle metadata. The ones with no
     * catalogue equivalent ("Couch Stretch", "Rowing Machine") carry
     * `bodyPart` and `target` here instead, so the muscle map has something to
     * work from on seeded data rather than a hole.
     */
    type ExSpec = {
      key: string;
      name: string;
      muscle: string;
      /** Catalogue vocabulary — drives increments and muscle-weight fallback. */
      bodyPart: string;
      /** Catalogue vocabulary — the primary muscle. */
      target: string;
      equipment: string;
      kind: "strength" | "cardio" | "mobility" | "duration";
    };
    const CARDIO = "cardiovascular system";
    const catalogue: ExSpec[] = [
      { key: "bench", name: "Barbell Bench Press", muscle: "chest", bodyPart: "chest", target: "pectorals", equipment: "barbell", kind: "strength" },
      { key: "incline_db", name: "Incline Dumbbell Press", muscle: "chest", bodyPart: "chest", target: "pectorals", equipment: "dumbbell", kind: "strength" },
      { key: "ohp", name: "Overhead Press", muscle: "shoulders", bodyPart: "shoulders", target: "delts", equipment: "barbell", kind: "strength" },
      { key: "lateral", name: "Dumbbell Lateral Raise", muscle: "shoulders", bodyPart: "shoulders", target: "delts", equipment: "dumbbell", kind: "strength" },
      { key: "row", name: "Barbell Row", muscle: "back", bodyPart: "back", target: "upper back", equipment: "barbell", kind: "strength" },
      { key: "pulldown", name: "Lat Pulldown", muscle: "back", bodyPart: "back", target: "lats", equipment: "cable", kind: "strength" },
      { key: "cable_row", name: "Seated Cable Row", muscle: "back", bodyPart: "back", target: "upper back", equipment: "cable", kind: "strength" },
      { key: "pullup", name: "Pull-Up", muscle: "back", bodyPart: "back", target: "lats", equipment: "bodyweight", kind: "strength" },
      { key: "face_pull", name: "Face Pull", muscle: "shoulders", bodyPart: "shoulders", target: "delts", equipment: "cable", kind: "strength" },
      { key: "curl", name: "Barbell Curl", muscle: "arms", bodyPart: "upper arms", target: "biceps", equipment: "barbell", kind: "strength" },
      { key: "pushdown", name: "Triceps Rope Pushdown", muscle: "arms", bodyPart: "upper arms", target: "triceps", equipment: "cable", kind: "strength" },
      { key: "squat", name: "Barbell Back Squat", muscle: "legs", bodyPart: "upper legs", target: "quads", equipment: "barbell", kind: "strength" },
      { key: "rdl", name: "Romanian Deadlift", muscle: "hamstrings", bodyPart: "upper legs", target: "hamstrings", equipment: "barbell", kind: "strength" },
      { key: "deadlift", name: "Conventional Deadlift", muscle: "back", bodyPart: "upper legs", target: "glutes", equipment: "barbell", kind: "strength" },
      { key: "leg_press", name: "Leg Press", muscle: "legs", bodyPart: "upper legs", target: "quads", equipment: "machine", kind: "strength" },
      { key: "leg_curl", name: "Seated Leg Curl", muscle: "hamstrings", bodyPart: "upper legs", target: "hamstrings", equipment: "machine", kind: "strength" },
      { key: "split_squat", name: "Bulgarian Split Squat", muscle: "legs", bodyPart: "upper legs", target: "quads", equipment: "dumbbell", kind: "strength" },
      { key: "hip_thrust", name: "Hip Thrust", muscle: "glutes", bodyPart: "upper legs", target: "glutes", equipment: "barbell", kind: "strength" },
      { key: "leg_raise", name: "Hanging Leg Raise", muscle: "core", bodyPart: "waist", target: "abs", equipment: "bodyweight", kind: "strength" },
      { key: "running", name: "Running", muscle: "cardio", bodyPart: "cardio", target: CARDIO, equipment: "none", kind: "cardio" },
      { key: "cycling", name: "Cycling", muscle: "cardio", bodyPart: "cardio", target: CARDIO, equipment: "bike", kind: "cardio" },
      { key: "rower", name: "Rowing Machine", muscle: "cardio", bodyPart: "cardio", target: CARDIO, equipment: "machine", kind: "cardio" },
      { key: "treadmill_walk", name: "Incline Treadmill Walk", muscle: "cardio", bodyPart: "cardio", target: CARDIO, equipment: "machine", kind: "cardio" },
      { key: "plank", name: "Plank", muscle: "core", bodyPart: "waist", target: "abs", equipment: "bodyweight", kind: "duration" },
      { key: "dead_hang", name: "Dead Hang", muscle: "grip", bodyPart: "lower arms", target: "forearms", equipment: "bodyweight", kind: "duration" },
      { key: "couch_stretch", name: "Couch Stretch", muscle: "hips", bodyPart: "upper legs", target: "quads", equipment: "none", kind: "mobility" },
      { key: "t_spine", name: "Thoracic Rotations", muscle: "back", bodyPart: "back", target: "spine", equipment: "none", kind: "mobility" },
    ];

    const existingBuiltins = await db
      .select({
        id: s.exercises.id,
        name: s.exercises.name,
        bodyPart: s.exercises.bodyPart,
        targetMuscle: s.exercises.targetMuscle,
      })
      .from(s.exercises)
      .where(isNull(s.exercises.userId));
    const builtinByName = new Map(existingBuiltins.map((e) => [e.name, e]));

    const exId: Record<string, string> = {};
    const newBuiltins: (typeof s.exercises.$inferInsert)[] = [];
    let backfilled = 0;
    for (const spec of catalogue) {
      const existing = builtinByName.get(spec.name);
      if (existing) {
        exId[spec.key] = existing.id;
        // Only fill in what is missing. A row the catalogue import has already
        // adopted carries better metadata than this table does, and must not
        // be overwritten by it.
        if (!existing.bodyPart || !existing.targetMuscle) {
          await db
            .update(s.exercises)
            .set({
              bodyPart: existing.bodyPart ?? spec.bodyPart,
              targetMuscle: existing.targetMuscle ?? spec.target,
              updatedAt: new Date(),
            })
            .where(eq(s.exercises.id, existing.id));
          backfilled++;
        }
        continue;
      }
      exId[spec.key] = newId();
      newBuiltins.push({
        id: exId[spec.key],
        userId: null,
        name: spec.name,
        muscleGroup: spec.muscle,
        bodyPart: spec.bodyPart,
        targetMuscle: spec.target,
        equipment: spec.equipment,
        kind: spec.kind,
        bodyweight: spec.equipment === "bodyweight",
        isCustom: false,
      });
    }
    await insertChunked("exercises (built-in, inserted)", newBuiltins, (b) =>
      db.insert(s.exercises).values(b),
    );
    summary.push(["exercises (built-in, reused)", catalogue.length - newBuiltins.length]);
    if (backfilled) summary.push(["exercises (metadata backfilled)", backfilled]);

    const customExercises: (typeof s.exercises.$inferInsert)[] = [
      { key: "weighted_dip", name: "Weighted Dip", muscle: "chest", bodyPart: "chest", target: "triceps", equipment: "bodyweight" },
      { key: "sandbag", name: "Sandbag Carry", muscle: "full body", bodyPart: "upper legs", target: "glutes", equipment: "sandbag" },
    ].map((c) => {
      exId[c.key] = newId();
      return {
        id: exId[c.key],
        userId,
        name: c.name,
        muscleGroup: c.muscle,
        bodyPart: c.bodyPart,
        targetMuscle: c.target,
        equipment: c.equipment,
        kind: "strength" as const,
        isCustom: true,
        notes: "Added from the quick-add sheet.",
      };
    });
    await insertChunked("exercises (custom)", customExercises, (b) =>
      db.insert(s.exercises).values(b),
    );

    const routineIds = { upper: newId(), lower: newId(), run: newId() };
    await insertChunked(
      "routines",
      [
        {
          id: routineIds.upper,
          userId,
          name: "Upper A",
          folder: "Upper / Lower",
          notes: "Push/pull balance. Add 1.25 kg to bench when all sets hit 8.",
          sort: 0,
        },
        {
          id: routineIds.lower,
          userId,
          name: "Lower A",
          folder: "Upper / Lower",
          notes: "Squat first, hinge second. Leave one rep in reserve on the last set.",
          sort: 1,
        },
        {
          id: routineIds.run,
          userId,
          name: "5K Base Building",
          folder: "Running",
          notes: "Zone 2 only. If you can't hold a conversation, slow down.",
          sort: 2,
        },
      ],
      (b) => db.insert(s.routines).values(b),
    );

    const routinePlan: Record<"upper" | "lower" | "run", Array<{ key: string; sets: number; reps: number | null; weight: number | null; rest: number }>> = {
      upper: [
        { key: "bench", sets: 4, reps: 8, weight: 70, rest: 180 },
        { key: "row", sets: 4, reps: 8, weight: 60, rest: 150 },
        { key: "ohp", sets: 3, reps: 8, weight: 42.5, rest: 150 },
        { key: "pulldown", sets: 3, reps: 10, weight: 55, rest: 120 },
        { key: "lateral", sets: 3, reps: 14, weight: 10, rest: 60 },
        { key: "pushdown", sets: 3, reps: 12, weight: 25, rest: 60 },
      ],
      lower: [
        { key: "squat", sets: 4, reps: 6, weight: 90, rest: 210 },
        { key: "rdl", sets: 3, reps: 8, weight: 70, rest: 180 },
        { key: "leg_press", sets: 3, reps: 12, weight: 140, rest: 150 },
        { key: "leg_curl", sets: 3, reps: 12, weight: 45, rest: 90 },
        { key: "leg_raise", sets: 3, reps: 12, weight: null, rest: 90 },
      ],
      run: [
        { key: "running", sets: 1, reps: null, weight: null, rest: 0 },
        { key: "couch_stretch", sets: 2, reps: null, weight: null, rest: 30 },
      ],
    };

    const routineExerciseRows: (typeof s.routineExercises.$inferInsert)[] = [];
    for (const [routineKey, entries] of Object.entries(routinePlan) as Array<
      ["upper" | "lower" | "run", (typeof routinePlan)["upper"]]
    >) {
      entries.forEach((entry, index) => {
        routineExerciseRows.push({
          id: newId(),
          routineId: routineIds[routineKey],
          exerciseId: exId[entry.key],
          sort: index,
          targetSets: entry.sets,
          targetReps: entry.reps,
          targetWeightKg: entry.weight,
          restSeconds: entry.rest,
        });
      });
    }
    await insertChunked("routine_exercises", routineExerciseRows, (b) =>
      db.insert(s.routineExercises).values(b),
    );

    /**
     * Working weights per exercise: `base` on week 0, stepping up every
     * `everyWeeks` weeks, with a deload every eighth week. That trend is the
     * signal the progression charts and PR detection exist to find.
     */
    const progression: Record<string, { base: number; step: number; everyWeeks: number; reps: number[] }> = {
      bench: { base: 70, step: 1.25, everyWeeks: 3, reps: [8, 8, 6] },
      row: { base: 60, step: 2.5, everyWeeks: 3, reps: [8, 8, 8] },
      ohp: { base: 42.5, step: 1.25, everyWeeks: 4, reps: [8, 7, 6] },
      pulldown: { base: 55, step: 2.5, everyWeeks: 4, reps: [10, 10, 9] },
      lateral: { base: 10, step: 1.25, everyWeeks: 6, reps: [14, 13, 12] },
      pushdown: { base: 25, step: 2.5, everyWeeks: 5, reps: [12, 12, 11] },
      squat: { base: 90, step: 2.5, everyWeeks: 2, reps: [6, 6, 5] },
      rdl: { base: 70, step: 2.5, everyWeeks: 3, reps: [8, 8, 8] },
      leg_press: { base: 140, step: 5, everyWeeks: 3, reps: [12, 12, 10] },
      leg_curl: { base: 45, step: 2.5, everyWeeks: 5, reps: [12, 12, 11] },
      leg_raise: { base: 0, step: 0, everyWeeks: 1, reps: [12, 11, 10] },
    };

    function workingWeight(key: string, week: number): number | null {
      const plan = progression[key];
      if (!plan || plan.base === 0) return null;
      const raw = plan.base + Math.floor(week / plan.everyWeeks) * plan.step;
      const deloaded = week % 8 === 7 ? raw * 0.9 : raw;
      return roundTo(deloaded, 1.25);
    }

    type SessionKind = "upper" | "lower" | "run";
    const workoutRows: (typeof s.workouts.$inferInsert)[] = [];
    const workoutExerciseRows: (typeof s.workoutExercises.$inferInsert)[] = [];
    const workoutSetRows: (typeof s.workoutSets.$inferInsert)[] = [];
    const prRows: (typeof s.personalRecords.$inferInsert)[] = [];
    /** Dates a strength session happened — the gym habit is logged on these. */
    const liftDates: DateString[] = [];
    const bestWeight = new Map<string, number>();
    const bestEpley = new Map<string, number>();
    let bestPaceSecPerKm = Number.POSITIVE_INFINITY;
    let totalRunDistanceM = 0;

    // Two "life happened" weeks: a holiday and a week off with a calf niggle.
    const skippedWeeks = new Set([9, 18]);

    for (const date of ALL_DAYS) {
      const week = Math.floor(diffDays(date, START) / 7);
      if (skippedWeeks.has(week)) continue;
      const dow = dayOfWeek(date);

      let kind: SessionKind | null = null;
      if (dow === 1 && rngFit.chance(0.85)) kind = "upper";
      else if (dow === 4 && rngFit.chance(0.8)) kind = "lower";
      else if (dow === 6 && rngFit.chance(0.5)) kind = "run";
      if (!kind) continue;

      const workoutId = newId();
      const startHour = kind === "run" ? 7 : 18;
      const startedAt = at(date, startHour, rngFit.int(0, 45));
      const minutes = kind === "run" ? rngFit.int(38, 74) : rngFit.int(52, 78);
      const endedAt = new Date(startedAt.getTime() + minutes * 60_000);

      workoutRows.push({
        id: workoutId,
        userId,
        routineId: routineIds[kind],
        date,
        startedAt,
        endedAt,
        name: kind === "run" ? "Zone 2 Run" : kind === "upper" ? "Upper A" : "Lower A",
        notes:
          kind === "run"
            ? rngFit.pick(["Canal loop.", "Felt easy the whole way.", "Windy out.", null as unknown as string])
            : rngFit.pick(["Felt strong.", "Low sleep, kept it short.", "Bar speed good.", null as unknown as string]),
        perceivedEffort: rngFit.int(6, 9),
        createdAt: endedAt,
        updatedAt: endedAt,
      });

      if (kind === "run") {
        const weId = newId();
        workoutExerciseRows.push({ id: weId, workoutId, exerciseId: exId.running, sort: 0 });
        const distanceM = rngFit.int(5, 13) * 1000 + rngFit.int(0, 9) * 100;
        // Pace improves ~50 s/km across the window, with day-to-day noise.
        const paceSecPerKm = Math.round(
          355 - (diffDays(date, START) / DAYS) * 50 + rngFit.int(-14, 16),
        );
        const durationS = Math.round((distanceM / 1000) * paceSecPerKm);
        totalRunDistanceM += distanceM;
        const setId = newId();
        workoutSetRows.push({
          id: setId,
          workoutExerciseId: weId,
          setIndex: 1,
          kind: "normal",
          distanceM,
          durationS,
          rpe: rngFit.float(5, 7.5, 1),
        });
        if (paceSecPerKm < bestPaceSecPerKm && distanceM >= 5000) {
          bestPaceSecPerKm = paceSecPerKm;
          prRows.push({
            id: newId(),
            userId,
            exerciseId: exId.running,
            kind: "best_pace",
            value: paceSecPerKm,
            achievedAt: endedAt,
            workoutSetId: setId,
            createdAt: endedAt,
          });
        }
        const stretchId = newId();
        workoutExerciseRows.push({ id: stretchId, workoutId, exerciseId: exId.couch_stretch, sort: 1 });
        for (let i = 1; i <= 2; i++) {
          workoutSetRows.push({
            id: newId(),
            workoutExerciseId: stretchId,
            setIndex: i,
            kind: "normal",
            durationS: 60,
          });
        }
        continue;
      }

      liftDates.push(date);
      const entries = routinePlan[kind];
      entries.forEach((entry, index) => {
        const weId = newId();
        workoutExerciseRows.push({
          id: weId,
          workoutId,
          exerciseId: exId[entry.key],
          sort: index,
        });

        const plan = progression[entry.key];
        const weight = workingWeight(entry.key, week);
        let setIndex = 1;

        if (weight !== null && index < 2) {
          // A warmup set on the two main lifts, as you'd actually log it.
          workoutSetRows.push({
            id: newId(),
            workoutExerciseId: weId,
            setIndex: setIndex++,
            kind: "warmup",
            reps: 8,
            weightKg: roundTo(weight * 0.5, 2.5),
            completed: true,
          });
        }

        const repScheme = plan?.reps ?? [10, 10, 10];
        repScheme.forEach((reps, i) => {
          const isLast = i === repScheme.length - 1;
          const actualReps = Math.max(1, reps + (rngFit.chance(0.18) ? -1 : 0));
          const setId = newId();
          workoutSetRows.push({
            id: setId,
            workoutExerciseId: weId,
            setIndex: setIndex++,
            kind: isLast && week % 4 === 3 ? "failure" : "normal",
            reps: actualReps,
            weightKg: weight,
            rpe: rngFit.float(7, 9.5, 1),
            completed: true,
          });

          if (weight === null) return;
          const previousBest = bestWeight.get(entry.key) ?? 0;
          if (weight > previousBest) {
            bestWeight.set(entry.key, weight);
            prRows.push({
              id: newId(),
              userId,
              exerciseId: exId[entry.key],
              kind: "max_weight",
              value: weight,
              achievedAt: endedAt,
              workoutSetId: setId,
              createdAt: endedAt,
            });
          }
          const epley = Math.round(weight * (1 + actualReps / 30) * 100) / 100;
          if (epley > (bestEpley.get(entry.key) ?? 0)) {
            bestEpley.set(entry.key, epley);
            if (rngFit.chance(0.35)) {
              prRows.push({
                id: newId(),
                userId,
                exerciseId: exId[entry.key],
                kind: "1rm",
                value: epley,
                achievedAt: endedAt,
                workoutSetId: setId,
                createdAt: endedAt,
              });
            }
          }
        });
      });
    }

    await insertChunked("workouts", workoutRows, (b) => db.insert(s.workouts).values(b));
    await insertChunked("workout_exercises", workoutExerciseRows, (b) =>
      db.insert(s.workoutExercises).values(b),
    );
    await insertChunked("workout_sets", workoutSetRows, (b) => db.insert(s.workoutSets).values(b));
    await insertChunked("personal_records", prRows, (b) => db.insert(s.personalRecords).values(b));

    /* ============================================================= habits = */

    const rngHab = rngFor("habits");

    type HabitSpec = {
      key: string;
      name: string;
      description: string;
      schedule: HabitSchedule;
      unit: string | null;
      target: number | null;
      difficulty: Difficulty;
      color: string;
      icon: string;
      /** Days the habit is logged, and with what value. */
      logs: (date: DateString) => number | null;
    };

    const meditateStreakStart = addDays(TODAY, -119); // 120 unbroken days
    const phoneHabitStart = addDays(TODAY, -23);

    const habitSpecs: HabitSpec[] = [
      {
        key: "meditate",
        name: "Meditate",
        description: "Ten minutes, first thing, before the phone comes on.",
        schedule: { kind: "daily" },
        unit: "minutes",
        target: 10,
        difficulty: "medium",
        color: "#8b5cf6",
        icon: "brain",
        logs: (date) => {
          if (date >= meditateStreakStart) return rngHab.int(10, 25);
          // Leave a clear break before the streak so it reads as unbroken-since.
          if (date >= addDays(meditateStreakStart, -3)) return null;
          return rngHab.chance(0.42) ? rngHab.int(5, 15) : null;
        },
      },
      {
        key: "reading",
        name: "Read 10 pages",
        description: "Non-fiction. Counts towards 75 Hard too.",
        schedule: { kind: "daily" },
        unit: "pages",
        target: 10,
        difficulty: "easy",
        color: "#f59e0b",
        icon: "book-open",
        logs: (date) => {
          const d = diffDays(date, START);
          // Strong for three months, then a slow decay — the shape the
          // "habit decaying vs its own 30-day baseline" rule looks for.
          const p = d < 92 ? 0.93 : Math.max(0.14, 0.93 - (d - 92) * 0.0095);
          return rngHab.chance(p) ? rngHab.int(10, 34) : null;
        },
      },
      {
        key: "gym",
        name: "Strength session",
        description: "Upper/lower split, four times a week when it goes well.",
        schedule: { kind: "times_per_week", timesPerWeek: 4 },
        unit: null,
        target: null,
        difficulty: "hard",
        color: "#ef4444",
        icon: "dumbbell",
        logs: (date) => (liftDates.includes(date) ? 1 : null),
      },
      {
        key: "leetcode",
        name: "LeetCode problem",
        description: "One problem every working day.",
        schedule: { kind: "weekdays", weekdays: [1, 2, 3, 4, 5] },
        unit: "problems",
        target: 1,
        difficulty: "medium",
        color: "#0ea5e9",
        icon: "code",
        logs: (date) => {
          const dow = dayOfWeek(date);
          if (dow === 0 || dow === 6) return null;
          // The deliberate day-of-week failure pattern: Mondays almost never
          // happen. Left here for the insights engine to find on its own.
          const p = dow === 1 ? 0.12 : 0.93;
          return rngHab.chance(p) ? rngHab.int(1, 3) : null;
        },
      },
      {
        key: "phone",
        name: "No phone before 9am",
        description: "Started this month. Hardest one on the list.",
        schedule: { kind: "daily" },
        unit: null,
        target: null,
        difficulty: "hard",
        color: "#14b8a6",
        icon: "smartphone-nfc",
        logs: (date) => (date >= phoneHabitStart && rngHab.chance(0.78) ? 1 : null),
      },
      {
        key: "stretch",
        name: "Stretch 10 minutes",
        description: "Hips and t-spine. Three times a week is enough.",
        schedule: { kind: "times_per_week", timesPerWeek: 3 },
        unit: "minutes",
        target: 10,
        difficulty: "trivial",
        color: "#22c55e",
        icon: "activity",
        logs: (date) => {
          const dow = dayOfWeek(date);
          if (dow !== 2 && dow !== 4 && dow !== 0) return null;
          return rngHab.chance(0.72) ? rngHab.int(8, 20) : null;
        },
      },
    ];

    const habitId: Record<string, string> = {};
    const habitDifficulty: Record<string, Difficulty> = {};
    const habitRows: (typeof s.habits.$inferInsert)[] = [];
    const habitLogRows: (typeof s.habitLogs.$inferInsert)[] = [];
    /** For the XP ledger: one award per habit log, scaled by difficulty. */
    const habitLogAwards: Array<{ id: string; date: DateString; difficulty: Difficulty }> = [];

    habitSpecs.forEach((spec, index) => {
      habitId[spec.key] = newId();
      habitDifficulty[spec.key] = spec.difficulty;
      habitRows.push({
        id: habitId[spec.key],
        userId,
        name: spec.name,
        description: spec.description,
        scheduleJson: spec.schedule,
        unit: spec.unit,
        targetValue: spec.target,
        color: spec.color,
        icon: spec.icon,
        difficulty: spec.difficulty,
        sort: index,
        createdAt: at(spec.key === "phone" ? phoneHabitStart : START, 8, 0),
        updatedAt: at(TODAY, 8, 0),
      });

      for (const date of ALL_DAYS) {
        const value = spec.logs(date);
        if (value === null) continue;
        const id = newId();
        habitLogRows.push({
          id,
          habitId: habitId[spec.key],
          date,
          value,
          createdAt: at(date, 21, 30),
          updatedAt: at(date, 21, 30),
        });
        habitLogAwards.push({ id, date, difficulty: spec.difficulty });
      }
    });

    await insertChunked("habits", habitRows, (b) => db.insert(s.habits).values(b));
    await insertChunked("habit_logs", habitLogRows, (b) => db.insert(s.habitLogs).values(b));

    /* ============================================================== tasks = */

    const rngTask = rngFor("tasks");

    const projectIds = {
      app: newId(),
      race: newId(),
      home: newId(),
      career: newId(),
    };
    await insertChunked(
      "projects",
      [
        { id: projectIds.app, userId, name: "Life Tracker App", color: "#6366f1", icon: "layout-dashboard", sort: 0 },
        { id: projectIds.race, userId, name: "Half Marathon", color: "#f97316", icon: "footprints", sort: 1, description: "Twelve weeks from 5 km to the start line.", dueOn: addDays(TODAY, 90) },
        { id: projectIds.home, userId, name: "Home & Admin", color: "#22c55e", icon: "home", sort: 2 },
        { id: projectIds.career, userId, name: "Career & Learning", color: "#0ea5e9", icon: "graduation-cap", sort: 3 },
      ],
      (b) => db.insert(s.projects).values(b),
    );
    await db.insert(s.projectNotes).values([
      { projectId: projectIds.race, date: addDays(TODAY, -9), body: "Picked the race and paid for it. No way out now." },
      { projectId: projectIds.race, date: addDays(TODAY, -2), body: "New shoes. 8 km without stopping." },
    ]);

    type TaskSpec = {
      title: string;
      project: keyof typeof projectIds;
      status: "todo" | "in_progress" | "done" | "cancelled";
      priority: "none" | "low" | "medium" | "high" | "urgent";
      /** Offsets in days from today. */
      due?: number;
      scheduled?: number;
      completed?: number;
      rrule?: string;
      notes?: string;
      /** Index into this same array — makes the task a subtask. */
      parent?: number;
    };

    const taskSpecs: TaskSpec[] = [
      { title: "Sketch the data model", project: "app", status: "done", priority: "high", completed: -160, due: -158 },
      { title: "Docker compose + Postgres 17", project: "app", status: "done", priority: "high", completed: -152 },
      { title: "Write the schema for every module", project: "app", status: "done", priority: "urgent", completed: -140, notes: "Including goals/challenges/gamification. Retrofitting a schema is the expensive mistake." },
      { title: "Auth: session cookie + bcrypt", project: "app", status: "done", priority: "medium", completed: -128 },
      { title: "App shell and bottom tab bar", project: "app", status: "done", priority: "medium", completed: -119 },
      { title: "Quick-add sheet: expense mode", project: "app", status: "done", priority: "high", completed: -96 },
      { title: "Habit check-off with streak ring", project: "app", status: "done", priority: "medium", completed: -74 },
      { title: "Calendar month view over calendar_items", project: "app", status: "in_progress", priority: "high", due: 4, scheduled: 1 },
      { title: "Note graph view with d3-force", project: "app", status: "todo", priority: "medium", due: 18 },
      { title: "CSV import wizard with column mapping", project: "app", status: "todo", priority: "medium", due: 32 },
      { title: "Parse the file with papaparse", project: "app", status: "todo", priority: "low", due: 30, parent: 9 },
      { title: "Dedupe rows on import_hash", project: "app", status: "todo", priority: "low", due: 31, parent: 9 },
      { title: "Rewrite the whole thing in Rust", project: "app", status: "cancelled", priority: "none", notes: "Fun for a weekend. Not the point of the app." },
      { title: "Weekly review", project: "app", status: "todo", priority: "medium", scheduled: 2, rrule: "FREQ=WEEKLY;BYDAY=SU", notes: "Insights page, budget vs actual, next week's plan." },

      { title: "Book the race entry", project: "race", status: "done", priority: "high", completed: -138 },
      { title: "Buy new running shoes", project: "race", status: "done", priority: "medium", completed: -120 },
      { title: "Build up to a 10k long run", project: "race", status: "done", priority: "medium", completed: -63 },
      { title: "Long run: 16km", project: "race", status: "in_progress", priority: "high", due: 2, scheduled: 2 },
      { title: "Book physio for the calf niggle", project: "race", status: "todo", priority: "urgent", due: 3 },
      { title: "Plan race-day nutrition", project: "race", status: "todo", priority: "low", due: 40 },
      { title: "Sub-25 parkrun attempt", project: "race", status: "todo", priority: "medium", due: 13, scheduled: 13 },
      { title: "Join the Tuesday club run", project: "race", status: "cancelled", priority: "low" },
      { title: "Order the race photos", project: "race", status: "todo", priority: "none" },

      { title: "Renew passport", project: "home", status: "done", priority: "urgent", completed: -170 },
      { title: "Cancel unused subscriptions", project: "home", status: "done", priority: "medium", completed: -101, notes: "Killed two streaming services. Saved ₹1,749/month." },
      { title: "Fix the bathroom extractor fan", project: "home", status: "todo", priority: "medium", due: -9 },
      { title: "Deep clean the kitchen", project: "home", status: "done", priority: "low", completed: -21 },
      { title: "Renters insurance renewal", project: "home", status: "todo", priority: "high", due: 26 },
      { title: "Book the dentist", project: "home", status: "done", priority: "medium", completed: -44 },
      { title: "Sell the old monitor", project: "home", status: "cancelled", priority: "none" },
      { title: "Pay the credit card bill", project: "home", status: "todo", priority: "high", due: 6, rrule: "FREQ=MONTHLY;BYMONTHDAY=27" },
      { title: "Replace the bike brake pads", project: "home", status: "in_progress", priority: "medium", due: 8 },
      { title: "Sort out the boxes in the loft", project: "home", status: "todo", priority: "none" },
      { title: "Descale the kettle", project: "home", status: "done", priority: "none", completed: -7 },

      { title: "LeetCode: finish the graph section", project: "career", status: "in_progress", priority: "high", due: 10 },
      { title: "Read DDIA chapter 5", project: "career", status: "done", priority: "medium", completed: -55 },
      { title: "Write up the system-design notes", project: "career", status: "done", priority: "medium", completed: -33 },
      { title: "Update the CV", project: "career", status: "todo", priority: "high", due: 21 },
      { title: "Mock interview with S.", project: "career", status: "done", priority: "high", completed: -12 },
      { title: "Apply to three roles", project: "career", status: "todo", priority: "urgent", due: 5, scheduled: 0 },
      { title: "Learn Postgres window functions", project: "career", status: "done", priority: "medium", completed: -87 },
      { title: "Blog post: deriving streaks in SQL", project: "career", status: "todo", priority: "low", due: 55 },
      { title: "Weekend Rust course", project: "career", status: "cancelled", priority: "none" },
    ];

    const taskIds = taskSpecs.map(() => newId());
    const taskRows: (typeof s.tasks.$inferInsert)[] = taskSpecs.map((spec, index) => {
      const completedOn = spec.completed === undefined ? null : addDays(TODAY, spec.completed);
      return {
        id: taskIds[index],
        userId,
        title: spec.title,
        notes: spec.notes ?? null,
        status: spec.status,
        priority: spec.priority,
        dueAt: spec.due === undefined ? null : at(addDays(TODAY, spec.due), 17, 0),
        scheduledFor: spec.scheduled === undefined ? null : addDays(TODAY, spec.scheduled),
        completedAt: completedOn === null ? null : at(completedOn, rngTask.int(9, 21), rngTask.int(0, 59)),
        projectId: projectIds[spec.project],
        recurrenceRule: spec.rrule ?? null,
        parentTaskId: spec.parent === undefined ? null : taskIds[spec.parent],
        sort: index,
        createdAt: at(completedOn ? addDays(completedOn, -rngTask.int(2, 20)) : START, 10, 0),
        updatedAt: completedOn ? at(completedOn, 18, 0) : at(TODAY, 10, 0),
      };
    });
    await insertChunked("tasks", taskRows, (b) => db.insert(s.tasks).values(b));

    /**
     * The weekly plan. Upper Monday and Thursday, Lower Tuesday and Friday, a
     * run on Sunday — which is the shape the seeded workouts already follow,
     * so the plan and the history agree instead of contradicting each other.
     */
    await insertChunked(
      "routine_schedule",
      (
        [
          [1, routineIds.upper],
          [2, routineIds.lower],
          [4, routineIds.upper],
          [5, routineIds.lower],
          [0, routineIds.run],
        ] as const
      ).map(([weekday, routineId]) => ({
        id: newId(),
        userId,
        weekday,
        routineId,
      })),
      (b) => db.insert(s.routineSchedule).values(b),
    );

    /* One deliberate rest day this week, so the override path has a live example. */
    await insertChunked(
      "plan_overrides",
      [{ id: newId(), userId, date: addDays(TODAY, 2), routineId: null }],
      (b) => db.insert(s.planOverrides).values(b),
    );

    /* ================================================================ food = */

    const rngFood = rngFor("food");

    /**
     * A personal food list, not a database. These are the things the demo
     * eats, with figures taken from ordinary labels — including one
     * (whey protein) that lists only calories and protein, because that is
     * what half of real labels do and the day view has to say so rather than
     * quietly treating the gaps as zero.
     */
    type FoodSpec = {
      key: string;
      name: string;
      brand?: string;
      size: number;
      unit: string;
      kcal: number;
      p: number | null;
      c: number | null;
      f: number | null;
      fib: number | null;
      sug: number | null;
    };
    const foodSpecs: FoodSpec[] = [
      { key: "chicken", name: "Chicken breast", size: 100, unit: "g", kcal: 165, p: 31, c: 0, f: 3.6, fib: 0, sug: 0 },
      { key: "rice", name: "Basmati rice, cooked", size: 100, unit: "g", kcal: 130, p: 2.7, c: 28, f: 0.3, fib: 0.4, sug: 0.1 },
      { key: "egg", name: "Whole egg", size: 1, unit: "piece", kcal: 78, p: 6.3, c: 0.6, f: 5.3, fib: 0, sug: 0.6 },
      { key: "yoghurt", name: "Greek yoghurt", brand: "Epigamia", size: 100, unit: "g", kcal: 97, p: 9, c: 6, f: 4, fib: 0, sug: 5 },
      { key: "whey", name: "Whey protein", size: 30, unit: "g", kcal: 120, p: 24, c: null, f: null, fib: null, sug: null },
      { key: "banana", name: "Banana", size: 1, unit: "piece", kcal: 105, p: 1.3, c: 27, f: 0.4, fib: 3.1, sug: 14 },
      { key: "almonds", name: "Almonds", size: 30, unit: "g", kcal: 174, p: 6.4, c: 6.1, f: 15, fib: 3.8, sug: 1.2 },
      { key: "dal", name: "Dal, cooked", size: 150, unit: "g", kcal: 176, p: 12, c: 30, f: 1.1, fib: 11, sug: 2 },
      { key: "roti", name: "Roti", size: 1, unit: "piece", kcal: 104, p: 3, c: 20, f: 1.9, fib: 2.7, sug: 0.5 },
      { key: "paneer", name: "Paneer", size: 100, unit: "g", kcal: 265, p: 18, c: 1.2, f: 21, fib: 0, sug: 1.2 },
      { key: "oats", name: "Rolled oats", size: 40, unit: "g", kcal: 150, p: 5.3, c: 27, f: 2.6, fib: 4, sug: 0.4 },
      { key: "coffee", name: "Coffee with milk", size: 1, unit: "cup", kcal: 45, p: 2.4, c: 4.5, f: 1.9, fib: 0, sug: 4.5 },
    ];

    const foodId: Record<string, string> = {};
    const foodRows = foodSpecs.map((spec, index) => {
      foodId[spec.key] = newId();
      return {
        id: foodId[spec.key],
        userId,
        name: spec.name,
        brand: spec.brand ?? null,
        servingSize: spec.size,
        servingUnit: spec.unit,
        kcal: spec.kcal,
        proteinG: spec.p,
        carbsG: spec.c,
        fatG: spec.f,
        fibreG: spec.fib,
        sugarG: spec.sug,
        sort: index,
        createdAt: at(addDays(TODAY, -120), 9, 0),
      };
    });
    await insertChunked("foods", foodRows, (b) => db.insert(s.foods).values(b));

    await insertChunked(
      "nutrition_targets",
      [
        {
          id: newId(),
          userId,
          kcal: 2400,
          proteinG: 160,
          carbsG: 260,
          fatG: 70,
          fibreG: 30,
          sugarG: 60,
        },
      ],
      (b) => db.insert(s.nutritionTargets).values(b),
    );

    /**
     * The last six weeks of eating. A repeating skeleton with the portions
     * jittered, because the point of the module is that a personal list plus
     * roughly-repeating days makes logging two taps — and demo data that never
     * repeats would hide exactly that.
     */
    const foodUnit = Object.fromEntries(
      foodSpecs.map((spec) => [spec.key, spec.unit]),
    );
    /** Countable units stay whole; weights round to 5 g, the way a scale reads. */
    const jitter = (base: number, unit: string) => {
      const raw = base * (0.8 + rngFood.next() * 0.4);
      if (unit === "g" || unit === "ml") return Math.max(5, Math.round(raw / 5) * 5);
      return Math.max(1, Math.round(raw));
    };

    const foodEntryRows: (typeof s.foodEntries.$inferInsert)[] = [];
    const skeleton: { key: string; amount: number }[] = [
      { key: "oats", amount: 40 },
      { key: "whey", amount: 30 },
      { key: "coffee", amount: 1 },
      { key: "chicken", amount: 180 },
      { key: "rice", amount: 200 },
      { key: "dal", amount: 150 },
      { key: "roti", amount: 2 },
      { key: "yoghurt", amount: 100 },
    ];

    for (const day of eachDay(addDays(TODAY, -41), TODAY)) {
      // A couple of days a month go unlogged. Tracking is never unbroken, and
      // a heatmap of pure green is a lie.
      if (rngFood.next() < 0.08) continue;

      for (const item of skeleton) {
        if (rngFood.next() < 0.2) continue;
        foodEntryRows.push({
          id: newId(),
          userId,
          foodId: foodId[item.key],
          date: day,
          // Jittered, then rounded to something a person would actually say.
          // Nobody eats 1.7 roti, and nobody weighs chicken to a tenth of a
          // gram — demo data that does reads as generated, because it is.
          amount: jitter(item.amount, foodUnit[item.key]),
          createdAt: at(day, rngFood.int(7, 21), rngFood.int(0, 59)),
        });
      }

      // Something extra, most days.
      if (rngFood.next() < 0.6) {
        const extra = rngFood.pick(["banana", "almonds", "egg", "paneer"]);
        foodEntryRows.push({
          id: newId(),
          userId,
          foodId: foodId[extra],
          date: day,
          amount: extra === "egg" ? rngFood.int(1, 3) : extra === "almonds" ? 30 : 100,
          createdAt: at(day, rngFood.int(15, 22), rngFood.int(0, 59)),
        });
      }
    }
    await insertChunked("food_entries", foodEntryRows, (b) =>
      db.insert(s.foodEntries).values(b),
    );

    /* ============================================================== notes = */

    type NoteSpec = { title: string; kind: "note" | "journal"; date: DateString | null; pinned?: boolean; body: string };

    const noteSpecs: NoteSpec[] = [
      {
        title: "Life Tracker — Product Notes",
        kind: "note",
        date: addDays(TODAY, -168),
        pinned: true,
        body: `# Life Tracker

One app for finance, habits, notes, tasks, fitness, goals and challenges, tied
together by a calendar specialised for my life.

## Principles

- **One date axis.** Everything dated unions into \`calendar_items\`.
- **Derived, never stored.** Streaks, XP, PRs, goal progress.
- **Money is integer minor units.** Never floats, anywhere.
- Encouraging, never shaming — missed days are grey, not red.

Details live in [[Data Model Decisions]] and [[Insights Engine Ideas]].`,
      },
      {
        title: "Data Model Decisions",
        kind: "note",
        date: addDays(TODAY, -166),
        body: `# Data model decisions

- Client generates UUIDv7 ids so queued offline writes are idempotent.
- Transfers are *two* rows sharing a \`transfer_group_id\`. A transfer that
  doesn't sum to zero is a bug, not a feature.
- \`metric_series\` + \`metric_points\` absorbs body weight, resting HR and
  LeetCode rating without a migration.

Open question: how far to push the polymorphic \`goal_links.source_id\`.

See also [[Life Tracker — Product Notes]] and [[Postgres Window Functions]].`,
      },
      {
        title: "Insights Engine Ideas",
        kind: "note",
        date: addDays(TODAY, -151),
        body: `# Insights engine

Rule-based, not an LLM: deterministic, free, offline, and the data never leaves
the machine.

1. Category spend vs 3-month average.
2. Budget burn-rate projection.
3. Day-of-week failure pattern per habit.
4. Muscle group untrained for N days.
5. Cross-module correlations — the real payoff.

The habit rules need [[Habit Streak Rules]] to be exactly right first.`,
      },
      {
        title: "Habit Streak Rules",
        kind: "note",
        date: addDays(TODAY, -149),
        body: `# Streak rules

Two rules that decide every edge case:

- a day that isn't **scheduled** can never break a streak;
- **today is not a miss until it is over.**

\`\`\`ts
if (!isScheduled(schedule, date)) continue; // never breaks the chain
if (date === today && !logged) continue;    // still alive, just not grown
\`\`\`

Backfilling a day has to change the streak, which is why nothing is stored.
Referenced from [[Insights Engine Ideas]].`,
      },
      {
        title: "Postgres Window Functions",
        kind: "note",
        date: addDays(TODAY, -87),
        body: `# Window functions

The gaps-and-islands trick for streaks:

\`\`\`sql
SELECT date,
       date - (ROW_NUMBER() OVER (ORDER BY date))::int AS grp
FROM habit_logs
WHERE habit_id = $1;
\`\`\`

Consecutive days share a \`grp\`; the longest streak is the biggest group.

Filed under [[Data Model Decisions]]. Should re-read [[Zettelkasten]] on how to
link these properly.`,
      },
      {
        title: "Half Marathon Plan",
        kind: "note",
        date: addDays(TODAY, -140),
        body: `# Half marathon plan

16 weeks. Three runs a week, one long, everything else easy.

| Week | Long run |
|-----:|---------:|
| 1–4  | 8–11 km |
| 5–8  | 12–16 km |
| 9–12 | 16–19 km |
| 13–16| taper |

Zone 2 means *conversational*. If it hurts on the flat, slow down.

See [[Running Log — Week Notes]] and [[Race Day Checklist]].`,
      },
      {
        title: "Running Log — Week Notes",
        kind: "note",
        date: addDays(TODAY, -35),
        body: `# Running log

- Pace is drifting down without extra effort, which is the whole point.
- Calf niggle showed up on the week of the long run. Took a week off; it went.
- Cadence around 172. Fine.

Back to [[Half Marathon Plan]].`,
      },
      {
        title: "Race Day Checklist",
        kind: "note",
        date: addDays(TODAY, -30),
        body: `# Race day

- [ ] Number pinned the night before
- [ ] Gels at 6 km and 14 km
- [ ] Old shoes, not new ones
- [ ] Coffee 90 minutes before, not 20

From [[Half Marathon Plan]].`,
      },
      {
        title: "75 Hard — Attempt 2 Rules",
        kind: "note",
        date: addDays(TODAY, -41),
        body: `# 75 Hard, attempt 2

The rules, exactly as written, no negotiation:

1. Two 45-minute workouts, one of them **outdoors**
2. Follow the diet. No alcohol, no cheat meals
3. One gallon of water
4. Read 10 pages of non-fiction
5. Take a progress photo

Miss one, the attempt restarts at day 1. That is the point of it.

What killed the last one is written down in [[What Went Wrong In Attempt 1]].
The outdoor workout doubles as a session from [[Half Marathon Plan]].`,
      },
      {
        title: "What Went Wrong In Attempt 1",
        kind: "note",
        date: addDays(TODAY, -128),
        body: `# Attempt 1 — day 24

Failed on the second workout. Not because it was hard — because it was
*unscheduled*. It sat at the end of the day and the day ran out.

Fix for next time: the outdoor workout goes in the calendar at 07:00, before
anything can take the slot.

Everything else was fine: water, reading, diet, photo, all 23 days.

Next attempt is planned in [[75 Hard — Attempt 2 Rules]].`,
      },
      {
        title: "Budget Review — Method",
        kind: "note",
        date: addDays(TODAY, -60),
        body: `# Budget review, monthly

1. Import the statement, dedupe on \`import_hash\`.
2. Categorise anything uncategorised.
3. Compare each category to its 3-month average, not to a fantasy number.
4. Move the surplus to savings on the 29th, automatically.

The one line that keeps moving is in [[Eating Out Problem]].`,
      },
      {
        title: "Eating Out Problem",
        kind: "note",
        date: addDays(TODAY, -59),
        body: `# Eating out

It's never one big meal. It's five ₹1,100 ones on days I didn't plan dinner.

Hypothesis worth testing once the insights engine exists: **takeaway spend is
lower on days I train.** The data is already there.

Method in [[Budget Review — Method]].`,
      },
      {
        title: "Books to Read",
        kind: "note",
        date: addDays(TODAY, -110),
        body: `# Reading list

- *Designing Data-Intensive Applications* — in progress, see [[Reading Notes — DDIA]]
- *The Pragmatic Programmer* — re-read
- *Why We Sleep*
- *Endurance* — Shackleton, for the long runs

Ten pages a day is the rule. Ten pages is nothing; that's why it works.`,
      },
      {
        title: "Reading Notes — DDIA",
        kind: "note",
        date: addDays(TODAY, -55),
        body: `# DDIA notes

**Ch. 5 — Replication.** Leader/follower, replication lag, read-your-writes.

The useful reframing: *replication is a caching problem wearing a hat.*

Log-structured storage keeps coming back — same shape as the append-only
\`xp_events\` ledger in [[Data Model Decisions]].

Queries to try in [[Postgres Window Functions]]. Back to [[Books to Read]].`,
      },
      {
        title: "Lifting: Programming Notes",
        kind: "note",
        date: addDays(TODAY, -100),
        body: `# Programming

Upper/lower, four days, linear until it stops working:

- add 1.25 kg to bench when all sets hit the top of the rep range
- add 2.5 kg to squat every two weeks
- deload 10% every eighth week, no exceptions

Bench is the slow one — see [[Bench Press Sticking Point]].
Still want to read [[Barbell Medicine Programming]] properly.`,
      },
      {
        title: "Bench Press Sticking Point",
        kind: "note",
        date: addDays(TODAY, -46),
        body: `# Bench sticking point

Stalls two inches off the chest. Everything points at the mid-back, not the
triceps.

- more rows, heavier
- pause reps on the last set
- stop flaring the elbows at 90°

Programme context in [[Lifting: Programming Notes]].`,
      },
      {
        title: addDays(TODAY, -134),
        kind: "journal",
        date: addDays(TODAY, -134),
        body: `Day 18 of 75 Hard. The outdoor workout is the whole difficulty — everything
else takes minutes.

Spent the evening on the schema instead of the UI. Right call.`,
      },
      {
        title: addDays(TODAY, -128),
        kind: "journal",
        date: addDays(TODAY, -128),
        body: `Failed it. Day 24, second workout never happened.

Annoyed for an hour, then wrote [[What Went Wrong In Attempt 1]] instead of
sulking. Restarting when the diary is clearer — not tomorrow, for once.`,
      },
      {
        title: addDays(TODAY, -96),
        kind: "journal",
        date: addDays(TODAY, -96),
        body: `Quick-add sheet works. Logged a coffee in about four seconds, which was the
entire design target.

Long run felt easy at a pace that was hard in month one.`,
      },
      {
        title: addDays(TODAY, -60),
        kind: "journal",
        date: addDays(TODAY, -60),
        body: `Money check. Groceries fine, eating out not fine.

Wrote up [[Budget Review — Method]] so future-me doesn't invent a new process
every month.`,
      },
      {
        title: addDays(TODAY, -21),
        kind: "journal",
        date: addDays(TODAY, -21),
        body: `Reading habit has quietly fallen apart since about month three. Not a
catastrophe — noting it because the app should have told me before I noticed.

Meditation streak still going. Longest I've kept anything.`,
      },
      {
        title: addDays(TODAY, -3),
        kind: "journal",
        date: addDays(TODAY, -3),
        body: `Good week. Bench moved, the run felt easy, 75 Hard is past the point where it
was last time.

Tomorrow: calendar view over \`calendar_items\`. Everything else is waiting on
it. See [[Life Tracker — Product Notes]].`,
      },
    ];

    const noteIds = noteSpecs.map(() => newId());
    const noteIdByTitle = new Map(noteSpecs.map((spec, i) => [spec.title, noteIds[i]]));

    const noteRows: (typeof s.notes.$inferInsert)[] = noteSpecs.map((spec, index) => ({
      id: noteIds[index],
      userId,
      title: spec.title,
      bodyMd: spec.body,
      kind: spec.kind,
      date: spec.date,
      pinned: spec.pinned ?? false,
      createdAt: at(spec.date ?? START, 20, 15),
      updatedAt: at(spec.date ?? START, 20, 40),
    }));
    await insertChunked("notes", noteRows, (b) => db.insert(s.notes).values(b));

    /**
     * Links are parsed out of the bodies exactly as the app will do it on save,
     * so what the graph shows always matches what the markdown says. A title
     * with no note behind it stays unresolved: `target_note_id` null,
     * `target_title_raw` kept so it resolves the day that note is created.
     */
    const WIKILINK_RE = /\[\[([^\]|]+?)(?:\|[^\]]+?)?\]\]/g;
    const noteLinkRows: (typeof s.noteLinks.$inferInsert)[] = [];
    let unresolvedLinks = 0;
    noteSpecs.forEach((spec, index) => {
      const seen = new Set<string>();
      for (const match of spec.body.matchAll(WIKILINK_RE)) {
        const target = match[1].trim();
        if (seen.has(target)) continue;
        seen.add(target);
        const targetId = noteIdByTitle.get(target) ?? null;
        if (!targetId) unresolvedLinks++;
        noteLinkRows.push({
          id: newId(),
          sourceNoteId: noteIds[index],
          targetNoteId: targetId,
          targetTitleRaw: target,
          createdAt: at(spec.date ?? START, 20, 40),
          updatedAt: at(spec.date ?? START, 20, 40),
        });
      }
    });
    await insertChunked("note_links", noteLinkRows, (b) => db.insert(s.noteLinks).values(b));

    /* ============================================================ metrics = */

    const rngMet = rngFor("metrics");

    const seriesIds = {
      weight: newId(),
      restingHr: newId(),
      leetcode: newId(),
      solved: newId(),
    };
    await insertChunked(
      "metric_series",
      [
        { id: seriesIds.weight, userId, key: "body_weight", name: "Body weight", unit: "kg", direction: "down" as const, color: "#0ea5e9", icon: "scale", sort: 0 },
        { id: seriesIds.restingHr, userId, key: "resting_hr", name: "Resting heart rate", unit: "bpm", direction: "down" as const, color: "#ef4444", icon: "heart-pulse", sort: 1 },
        { id: seriesIds.leetcode, userId, key: "leetcode_rating", name: "LeetCode rating", unit: "rating", direction: "up" as const, color: "#f59e0b", icon: "code", sort: 2 },
        { id: seriesIds.solved, userId, key: "leetcode_solved", name: "LeetCode problems solved", unit: "problems", direction: "up" as const, color: "#a855f7", icon: "list-checks", sort: 3 },
      ],
      (b) => db.insert(s.metricSeries).values(b),
    );

    const metricPointRows: (typeof s.metricPoints.$inferInsert)[] = [];
    let rating = 1412;
    let solved = 214;

    for (const date of ALL_DAYS) {
      const d = diffDays(date, START);

      // Body weight: slow downward trend, daily noise, a few skipped mornings.
      if (rngMet.chance(0.86)) {
        const trend = 84.6 - d * 0.028;
        metricPointRows.push({
          id: newId(),
          seriesId: seriesIds.weight,
          date,
          value: Math.round((trend + rngMet.float(-0.55, 0.55, 2)) * 10) / 10,
          createdAt: at(date, 7, 20),
          updatedAt: at(date, 7, 20),
        });
      }

      // Resting HR: every other morning, drifting down as the base builds.
      if (d % 2 === 0) {
        metricPointRows.push({
          id: newId(),
          seriesId: seriesIds.restingHr,
          date,
          value: Math.round(58 - d * 0.031 + rngMet.float(-1.6, 1.6, 1)),
          createdAt: at(date, 7, 25),
          updatedAt: at(date, 7, 25),
        });
      }

      // LeetCode: contests are Sundays. Plateaus, and two real dips.
      if (dayOfWeek(date) === 0) {
        const week = Math.floor(d / 7);
        let delta: number;
        if (week === 7 || week === 8 || week === 9) delta = rngMet.int(-4, 4); // plateau
        else if (week === 14 || week === 15) delta = rngMet.int(-3, 5); // plateau
        else if (week === 11) delta = -rngMet.int(18, 32); // bad contest
        else if (week === 20) delta = -rngMet.int(12, 26); // another one
        else delta = rngMet.int(6, 34);
        rating += delta;
        metricPointRows.push({
          id: newId(),
          seriesId: seriesIds.leetcode,
          date,
          value: rating,
          note: delta < 0 ? "Rough contest — misread the constraints." : null,
          createdAt: at(date, 12, 30),
          updatedAt: at(date, 12, 30),
        });
      }

      // Problems solved: a weekly cumulative count.
      if (dayOfWeek(date) === 1) {
        solved += rngMet.int(2, 9);
        metricPointRows.push({
          id: newId(),
          seriesId: seriesIds.solved,
          date,
          value: solved,
          createdAt: at(date, 22, 0),
          updatedAt: at(date, 22, 0),
        });
      }
    }
    await insertChunked("metric_points", metricPointRows, (b) =>
      db.insert(s.metricPoints).values(b),
    );

    /* ============================================================== goals = */

    const benchBest = bestWeight.get("bench") ?? 80;
    const savingsBalance =
      386_412 + txRows.filter((t) => t.accountId === accountIds.savings).reduce((sum, t) => sum + (t.amountMinor ?? 0), 0);

    const goalIds = {
      leetcode: newId(),
      savings: newId(),
      bench: newId(),
      meditate: newId(),
      running: newId(),
    };

    await insertChunked(
      "goals",
      [
        {
          id: goalIds.savings,
          userId,
          title: "Six months of rent in the bank",
          description: `₹8,00,000 in the Rainy Day account. Currently ₹${(savingsBalance / 100).toFixed(2)} — comfortably ahead of pace.`,
          targetValue: 800_000,
          unit: `${user.currency} minor`,
          startsOn: START,
          dueOn: addDays(TODAY, 150),
          status: "active" as const,
          color: "#0ea5e9",
          icon: "piggy-bank",
        },
        {
          id: goalIds.leetcode,
          userId,
          title: "Hit an 1800 LeetCode rating",
          description: "Contest rating only. Weekly contests, no rating farming.",
          targetValue: 1800,
          unit: "rating",
          startsOn: START,
          dueOn: addDays(TODAY, 120),
          status: "active" as const,
          color: "#f59e0b",
          icon: "code",
        },
        {
          id: goalIds.bench,
          userId,
          title: "Bench press 100 kg",
          description: `Best working set so far is ${benchBest} kg. Behind schedule at the current rate — this needs a programme change, not more willpower.`,
          targetValue: 100,
          unit: "kg",
          startsOn: START,
          dueOn: addDays(TODAY, 45),
          status: "active" as const,
          color: "#ef4444",
          icon: "dumbbell",
        },
        {
          id: goalIds.running,
          userId,
          projectId: projectIds.race,
          title: "Run 200 km before race day",
          description: "Cumulative distance across every logged run.",
          targetValue: 200_000,
          unit: "m",
          startsOn: START,
          dueOn: addDays(TODAY, 90),
          status: "active" as const,
          color: "#f97316",
          icon: "footprints",
        },
        {
          id: goalIds.meditate,
          userId,
          title: "Meditate 100 days straight",
          description: "Done — the streak is past 100 and still running.",
          targetValue: 100,
          unit: "days",
          startsOn: addDays(TODAY, -170),
          dueOn: addDays(TODAY, -6),
          status: "achieved" as const,
          color: "#8b5cf6",
          icon: "brain",
        },
      ],
      (b) => db.insert(s.goals).values(b),
    );

    await insertChunked(
      "goal_links",
      [
        { id: newId(), goalId: goalIds.savings, sourceType: "account" as const, sourceId: accountIds.savings, aggregation: "balance" as const },
        { id: newId(), goalId: goalIds.leetcode, sourceType: "metric_series" as const, sourceId: seriesIds.leetcode, aggregation: "latest" as const },
        { id: newId(), goalId: goalIds.bench, sourceType: "exercise" as const, sourceId: exId.bench, aggregation: "max_weight" as const },
        { id: newId(), goalId: goalIds.running, sourceType: "exercise" as const, sourceId: exId.running, aggregation: "sum_distance" as const },
        { id: newId(), goalId: goalIds.meditate, sourceType: "habit" as const, sourceId: habitId.meditate, aggregation: "streak" as const },
      ],
      (b) => db.insert(s.goalLinks).values(b),
    );

    /* ========================================================= challenges = */

    const rngChal = rngFor("challenges");

    const challengeId = newId();
    await insertChunked(
      "challenges",
      [
        {
          id: challengeId,
          userId,
          name: "75 Hard",
          description:
            "Two 45-minute workouts a day, one outdoors. Diet with no alcohol and no cheat meals. A gallon of water. Ten pages of non-fiction. A progress photo. Every day for 75 days — miss one and you start again at day one.",
          durationDays: 75,
          strictMode: true,
          icon: "flame",
          color: "#dc2626",
          status: "active" as const,
          createdAt: at(addDays(TODAY, -152), 8, 0),
          updatedAt: at(TODAY, 8, 0),
        },
      ],
      (b) => db.insert(s.challenges).values(b),
    );

    const ruleIds = {
      workout1: newId(),
      workout2: newId(),
      diet: newId(),
      water: newId(),
      reading: newId(),
      photo: newId(),
    };
    await insertChunked(
      "challenge_rules",
      [
        { id: ruleIds.workout1, challengeId, label: "45-minute workout", kind: "duration" as const, targetValue: 45, unit: "minutes", sort: 0 },
        // Auto-ticks off a logged run: the outdoor session is almost always one.
        { id: ruleIds.workout2, challengeId, label: "Second 45-minute workout — outdoors", kind: "duration" as const, targetValue: 45, unit: "minutes", sourceType: "exercise" as const, sourceId: exId.running, sort: 1 },
        { id: ruleIds.diet, challengeId, label: "Follow the diet — no alcohol, no cheat meals", kind: "bool" as const, sort: 2 },
        { id: ruleIds.water, challengeId, label: "Drink one gallon of water", kind: "metric" as const, targetValue: 3.785, unit: "L", sort: 3 },
        // Auto-ticks off the reading habit — one log, two places it counts.
        { id: ruleIds.reading, challengeId, label: "Read 10 pages of non-fiction", kind: "count" as const, targetValue: 10, unit: "pages", sourceType: "habit" as const, sourceId: habitId.reading, sort: 4 },
        { id: ruleIds.photo, challengeId, label: "Take a progress photo", kind: "bool" as const, sort: 5 },
      ],
      (b) => db.insert(s.challengeRules).values(b),
    );

    const attemptIds = { first: newId(), second: newId() };
    const attempt1Start = addDays(TODAY, -152);
    const attempt1FailedDay = 24; // the day the second workout never happened
    const attempt1End = addDays(attempt1Start, attempt1FailedDay - 1);
    const attempt2Start = addDays(TODAY, -41);
    const attempt2DayCount = diffDays(TODAY, attempt2Start) + 1; // today included

    await insertChunked(
      "challenge_attempts",
      [
        {
          id: attemptIds.first,
          challengeId,
          attemptNo: 1,
          startedOn: attempt1Start,
          endedOn: attempt1End,
          outcome: "failed" as const,
          note: "Missed the second workout on day 24. Strict mode: attempt over.",
          createdAt: at(attempt1Start, 6, 30),
          updatedAt: at(attempt1End, 23, 0),
        },
        {
          id: attemptIds.second,
          challengeId,
          attemptNo: 2,
          startedOn: attempt2Start,
          endedOn: null,
          outcome: "in_progress" as const,
          note: "Outdoor workout scheduled at 07:00 so the day can't eat it.",
          createdAt: at(attempt2Start, 6, 30),
          updatedAt: at(TODAY, 8, 0),
        },
      ],
      (b) => db.insert(s.challengeAttempts).values(b),
    );

    const challengeDayRows: (typeof s.challengeDays.$inferInsert)[] = [];
    const challengeRuleLogRows: (typeof s.challengeRuleLogs.$inferInsert)[] = [];
    /** Passed days earn XP; pending and failed ones do not. */
    const passedChallengeDays: Array<{ id: string; date: DateString }> = [];

    function logDay(
      attemptId: string,
      date: DateString,
      dayIndex: number,
      status: "passed" | "failed" | "pending",
      opts: { missingRule?: string; partial?: boolean } = {},
    ): void {
      const dayId = newId();
      challengeDayRows.push({
        id: dayId,
        attemptId,
        date,
        dayIndex,
        status,
        note: status === "failed" ? "Second workout never happened." : null,
        createdAt: at(date, 6, 30),
        updatedAt: at(date, 22, 30),
      });
      if (status === "passed") passedChallengeDays.push({ id: dayId, date });

      const done = (ruleId: string, value: number | null) => {
        challengeRuleLogRows.push({
          id: newId(),
          challengeDayId: dayId,
          ruleId,
          value,
          done: true,
          createdAt: at(date, 21, 0),
          updatedAt: at(date, 21, 0),
        });
      };

      const entries: Array<[string, number | null]> = [
        [ruleIds.workout1, rngChal.int(45, 75)],
        [ruleIds.workout2, rngChal.int(45, 68)],
        [ruleIds.diet, null],
        [ruleIds.water, rngChal.float(3.8, 4.6, 2)],
        [ruleIds.reading, rngChal.int(10, 26)],
        [ruleIds.photo, null],
      ];

      for (const [index, [ruleId, value]] of entries.entries()) {
        if (opts.missingRule === ruleId) {
          challengeRuleLogRows.push({
            id: newId(),
            challengeDayId: dayId,
            ruleId,
            value: 0,
            done: false,
            note: "Ran out of day.",
            createdAt: at(date, 23, 0),
            updatedAt: at(date, 23, 0),
          });
          continue;
        }
        // Today is only half-logged — it isn't over yet.
        if (opts.partial && index >= 3) continue;
        done(ruleId, value);
      }
    }

    for (let i = 1; i <= attempt1FailedDay; i++) {
      const date = addDays(attempt1Start, i - 1);
      if (i < attempt1FailedDay) logDay(attemptIds.first, date, i, "passed");
      else logDay(attemptIds.first, date, i, "failed", { missingRule: ruleIds.workout2 });
    }
    for (let i = 1; i <= attempt2DayCount; i++) {
      const date = addDays(attempt2Start, i - 1);
      const isToday = date === TODAY;
      logDay(attemptIds.second, date, i, isToday ? "pending" : "passed", { partial: isToday });
    }

    await insertChunked("challenge_days", challengeDayRows, (b) =>
      db.insert(s.challengeDays).values(b),
    );
    await insertChunked("challenge_rule_logs", challengeRuleLogRows, (b) =>
      db.insert(s.challengeRuleLogs).values(b),
    );

    /* ============================================================= events = */

    const eventRows: (typeof s.events.$inferInsert)[] = [
      { title: "Started 75 Hard (attempt 1)", description: "Day one. Optimistic.", offset: -152, kind: "milestone" as const, color: "#dc2626", allDay: true },
      { title: "Sam & Priya's wedding", description: "Peak District. Two nights.", offset: -119, kind: "event" as const, color: "#f472b6", allDay: true, hours: 0 },
      { title: "Half marathon entry confirmed", description: "Race number 4187.", offset: -138, kind: "milestone" as const, color: "#f97316", allDay: true },
      { title: "Holiday — Lisbon", description: "Seven days. No laptop.", offset: -119, kind: "event" as const, color: "#0ea5e9", allDay: true, days: 7 },
      { title: "New team at work", description: "Moved to platform. Same building, different problems.", offset: -104, kind: "milestone" as const, color: "#6366f1", allDay: true },
      { title: "Dentist", description: "Check-up and hygienist.", offset: -44, kind: "reminder" as const, color: "#22c55e", hours: 2 },
      { title: "Started 75 Hard (attempt 2)", description: "Outdoor workout goes in the calendar first this time.", offset: -41, kind: "milestone" as const, color: "#dc2626", allDay: true },
      { title: "Mum's birthday", description: "Call in the morning, card posted the week before.", offset: -12, kind: "event" as const, color: "#eab308", allDay: true, rrule: "FREQ=YEARLY" },
      { title: "Flat inspection", description: "Letting agent, 30 minutes.", offset: 9, kind: "reminder" as const, color: "#64748b", hours: 1 },
      { title: "Half marathon — race day", description: "07:30 start. Gels at 6 km and 14 km.", offset: 34, kind: "milestone" as const, color: "#f97316", allDay: true },
      { title: "Conference: Postgres London", description: "Two talks on logical replication.", offset: 52, kind: "event" as const, color: "#0ea5e9", allDay: true, days: 2 },
    ].map((e) => {
      const date = addDays(TODAY, e.offset);
      const startsAt = e.allDay ? at(date, 0, 0) : at(date, 9, 30);
      const endsAt = e.days
        ? at(addDays(date, e.days - 1), 23, 59)
        : e.hours
          ? new Date(startsAt.getTime() + e.hours * 3_600_000)
          : e.allDay
            ? at(date, 23, 59)
            : null;
      return {
        id: newId(),
        userId,
        title: e.title,
        description: e.description,
        startsAt,
        endsAt,
        allDay: e.allDay ?? false,
        kind: e.kind,
        color: e.color,
        recurrenceRule: e.rrule ?? null,
        location: null,
      };
    });
    await insertChunked("events", eventRows, (b) => db.insert(s.events).values(b));

    /* ======================================================== gamification = */

    /**
     * The ledger has to agree with everything above it, so it is *derived* from
     * the rows already generated rather than invented. `xp_events` is unique on
     * (source_type, source_id, reason), which is what makes a replayed mutation
     * a no-op — every award below therefore points at exactly one source row.
     */
    const xpRows: (typeof s.xpEvents.$inferInsert)[] = [];

    for (const award of habitLogAwards) {
      xpRows.push({
        id: newId(),
        userId,
        sourceType: "habit_log",
        sourceId: award.id,
        amount: xpForAction("habit_check", award.difficulty),
        reason: "habit_check",
        createdAt: at(award.date, 21, 30),
      });
    }
    taskSpecs.forEach((spec, index) => {
      if (spec.status !== "done" || spec.completed === undefined) return;
      const date = addDays(TODAY, spec.completed);
      xpRows.push({
        id: newId(),
        userId,
        sourceType: "task",
        sourceId: taskIds[index],
        amount: xpForAction(
          "task_complete",
          spec.priority === "urgent" ? "hard" : spec.priority === "high" ? "medium" : "easy",
        ),
        reason: "task_complete",
        createdAt: at(date, 18, 0),
      });
    });
    for (const workout of workoutRows) {
      xpRows.push({
        id: newId(),
        userId,
        sourceType: "workout",
        sourceId: workout.id!,
        amount: xpForAction("workout_logged"),
        reason: "workout_logged",
        createdAt: workout.endedAt as Date,
      });
    }
    for (const day of passedChallengeDays) {
      xpRows.push({
        id: newId(),
        userId,
        sourceType: "challenge_day",
        sourceId: day.id,
        amount: xpForAction("challenge_day"),
        reason: "challenge_day",
        createdAt: at(day.date, 22, 30),
      });
    }
    noteSpecs.forEach((spec, index) => {
      xpRows.push({
        id: newId(),
        userId,
        sourceType: "note",
        sourceId: noteIds[index],
        amount: xpForAction("note_created"),
        reason: "note_created",
        createdAt: at(spec.date ?? START, 20, 15),
      });
    });
    xpRows.push({
      id: newId(),
      userId,
      sourceType: "goal",
      sourceId: goalIds.meditate,
      amount: xpForAction("goal_complete"),
      reason: "goal_complete",
      createdAt: at(addDays(TODAY, -6), 9, 0),
    });

    /* Achievements are global (no user_id), so they are upserted by key rather
     * than deleted and re-created — another user's unlocks point at these rows. */
    const achievementSpecs = [
      { key: "first_step", name: "First Step", description: "Logged your very first anything.", icon: "sparkles", criteria: { kind: "any_log", count: 1 } },
      { key: "streak_30", name: "Thirty Days", description: "A 30-day streak on any habit.", icon: "flame", criteria: { kind: "habit_streak", days: 30 } },
      { key: "iron_will", name: "Iron Will", description: "A 100-day streak on any habit.", icon: "shield", criteria: { kind: "habit_streak", days: 100 } },
      { key: "gym_rat", name: "Gym Rat", description: "Logged 50 workouts.", icon: "dumbbell", criteria: { kind: "workout_count", count: 50 } },
      { key: "comeback_kid", name: "Comeback Kid", description: "Started a challenge again after a failed attempt.", icon: "rotate-ccw", criteria: { kind: "challenge_restart", count: 1 } },
      { key: "pr_machine", name: "PR Machine", description: "Ten personal records in one training block.", icon: "trophy", criteria: { kind: "pr_count", count: 10 } },
      { key: "budget_boss", name: "Budget Boss", description: "Stayed inside every budget for a whole month.", icon: "wallet", criteria: { kind: "budgets_met", months: 1 } },
      { key: "scribe", name: "Scribe", description: "Twenty notes written.", icon: "feather", criteria: { kind: "note_count", count: 20 } },
    ];

    const achievementIdByKey = new Map<string, string>();
    for (const spec of achievementSpecs) {
      const [row] = await db
        .insert(s.achievements)
        .values({
          id: newId(),
          key: spec.key,
          name: spec.name,
          description: spec.description,
          icon: spec.icon,
          criteriaJson: spec.criteria,
        })
        .onConflictDoUpdate({
          target: s.achievements.key,
          set: {
            name: spec.name,
            description: spec.description,
            icon: spec.icon,
            criteriaJson: spec.criteria,
            updatedAt: new Date(),
          },
        })
        .returning({ id: s.achievements.id });
      achievementIdByKey.set(spec.key, row.id);
    }
    summary.push(["achievements (upserted)", achievementSpecs.length]);

    const unlocked: Array<[string, number]> = [
      ["first_step", -181],
      ["streak_30", -90],
      ["iron_will", -20],
      ["gym_rat", -16],
      ["comeback_kid", -41],
    ];
    const userAchievementRows = unlocked.map(([key, offset]) => ({
      id: newId(),
      userId,
      achievementId: achievementIdByKey.get(key)!,
      unlockedAt: at(addDays(TODAY, offset), 20, 0),
    }));
    await insertChunked("user_achievements", userAchievementRows, (b) =>
      db.insert(s.userAchievements).values(b),
    );

    for (const [key, offset] of unlocked) {
      xpRows.push({
        id: newId(),
        userId,
        sourceType: "achievement",
        sourceId: achievementIdByKey.get(key)!,
        amount: 50,
        reason: `achievement:${key}`,
        createdAt: at(addDays(TODAY, offset), 20, 0),
      });
    }

    xpRows.sort((a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime());
    await insertChunked("xp_events", xpRows, (b) => db.insert(s.xpEvents).values(b));

    /* =========================================================== insights = */

    const mondayLogs = habitLogRows.filter(
      (l) => l.habitId === habitId.leetcode && dayOfWeek(l.date as DateString) === 1,
    ).length;
    const mondaysInWindow = ALL_DAYS.filter((d) => dayOfWeek(d) === 1).length;
    const totalXp = xpRows.reduce((sum, e) => sum + (e.amount ?? 0), 0);

    await insertChunked(
      "insights",
      [
        {
          id: newId(),
          userId,
          key: "habits.day_of_week_failure:leetcode",
          kind: "habits" as const,
          severity: "warning" as const,
          title: "Mondays are where LeetCode goes to die",
          body: `You've logged ${mondayLogs} of ${mondaysInWindow} Mondays, against 9 in 10 on every other weekday. Nothing wrong with the habit — the day just has no room in it. Try moving Monday's problem to Sunday evening.`,
          payloadJson: {
            habit: "LeetCode problem",
            weekday: "monday",
            completed: mondayLogs,
            scheduled: mondaysInWindow,
            otherWeekdayRate: 0.93,
          },
          periodStart: addDays(TODAY, -56),
          periodEnd: TODAY,
          createdAt: at(TODAY, 6, 0),
        },
        {
          id: newId(),
          userId,
          key: "finance.category_vs_3mo_avg:eating_out",
          kind: "finance" as const,
          severity: "info" as const,
          title: "Eating out is running ahead of its own average",
          body: "This month's dining spend is tracking about 18% above your last three months. It's five ordinary meals, not one big night — the fix is planning dinner, not willpower.",
          payloadJson: { category: "Eating Out", changePct: 0.18, basis: "3_month_average" },
          periodStart: startOfMonth(TODAY),
          periodEnd: TODAY,
          createdAt: at(TODAY, 6, 0),
        },
        {
          id: newId(),
          userId,
          key: "fitness.pr_detected:bench_press",
          kind: "fitness" as const,
          severity: "positive" as const,
          title: `Bench press is up to ${benchBest} kg`,
          body: "That's a new best working weight. Estimated 1RM has moved with it, and every set this block was logged — the progression is real, not a good day.",
          payloadJson: { exercise: "Barbell Bench Press", maxWeightKg: benchBest, kind: "max_weight" },
          periodStart: addDays(TODAY, -84),
          periodEnd: TODAY,
          createdAt: at(TODAY, 6, 0),
        },
        {
          id: newId(),
          userId,
          key: "habits.decaying_vs_baseline:reading",
          kind: "habits" as const,
          severity: "info" as const,
          title: "Reading has drifted from where it was",
          body: "Ten pages a day held for three months, then faded. It's still your easiest win and it's already a 75 Hard rule — one log covers both.",
          payloadJson: { habit: "Read 10 pages", earlyRate: 0.93, recentRate: 0.22, window: 30 },
          periodStart: addDays(TODAY, -30),
          periodEnd: TODAY,
          createdAt: at(TODAY, 6, 0),
        },
        {
          id: newId(),
          userId,
          key: "cross_module.training_vs_takeaway",
          kind: "cross_module" as const,
          severity: "positive" as const,
          title: "You spend less on takeaway on days you train",
          body: "Across the last six months, days with a logged workout carry noticeably fewer delivery transactions than days without. Worth knowing before the next 6pm decision.",
          payloadJson: { workoutDays: workoutRows.length, correlation: -0.31, category: "Eating Out" },
          periodStart: START,
          periodEnd: TODAY,
          createdAt: at(TODAY, 6, 0),
        },
      ],
      (b) => db.insert(s.insights).values(b),
    );

    /* ============================================================== tags == */

    const tagSpecs = [
      { key: "leetcode", name: "leetcode", color: "#f59e0b" },
      { key: "marathon", name: "marathon-training", color: "#f97316" },
      { key: "seventyfive", name: "75hard", color: "#dc2626" },
      { key: "reading", name: "reading", color: "#8b5cf6" },
      { key: "money", name: "money", color: "#22c55e" },
    ];
    const tagId: Record<string, string> = {};
    await insertChunked(
      "tags",
      tagSpecs.map((t) => {
        tagId[t.key] = newId();
        return { id: tagId[t.key], userId, name: t.name, color: t.color };
      }),
      (b) => db.insert(s.tags).values(b),
    );

    const taggingRows: (typeof s.taggings.$inferInsert)[] = [];
    const tagNote = (tagKey: string, title: string) => {
      const id = noteIdByTitle.get(title);
      if (id) taggingRows.push({ id: newId(), tagId: tagId[tagKey], entityType: "note", entityId: id });
    };
    tagNote("marathon", "Half Marathon Plan");
    tagNote("marathon", "Running Log — Week Notes");
    tagNote("marathon", "Race Day Checklist");
    tagNote("seventyfive", "75 Hard — Attempt 2 Rules");
    tagNote("seventyfive", "What Went Wrong In Attempt 1");
    tagNote("reading", "Books to Read");
    tagNote("reading", "Reading Notes — DDIA");
    tagNote("money", "Budget Review — Method");
    tagNote("money", "Eating Out Problem");
    tagNote("leetcode", "Postgres Window Functions");
    taggingRows.push(
      { id: newId(), tagId: tagId.leetcode, entityType: "habit", entityId: habitId.leetcode },
      { id: newId(), tagId: tagId.leetcode, entityType: "metric_series", entityId: seriesIds.leetcode },
      { id: newId(), tagId: tagId.marathon, entityType: "goal", entityId: goalIds.running },
      { id: newId(), tagId: tagId.marathon, entityType: "routine", entityId: routineIds.run },
      { id: newId(), tagId: tagId.seventyfive, entityType: "challenge", entityId: challengeId },
      { id: newId(), tagId: tagId.reading, entityType: "habit", entityId: habitId.reading },
      { id: newId(), tagId: tagId.money, entityType: "account", entityId: accountIds.savings },
    );
    for (const workout of workoutRows.filter((w) => w.routineId === routineIds.run).slice(0, 8)) {
      taggingRows.push({ id: newId(), tagId: tagId.marathon, entityType: "workout", entityId: workout.id! });
    }
    await insertChunked("taggings", taggingRows, (b) => db.insert(s.taggings).values(b));

    /* ============================================================ summary = */

    // Counted rather than hardcoded: this line is the check that a new module
    // actually reached the calendar, and a constant would keep saying it had.
    const [{ calendarCount, calendarSources }] = await db
      .select({
        calendarCount: raw<number>`count(*)::int`,
        calendarSources: raw<number>`count(distinct ${s.calendarItems.source})::int`,
      })
      .from(s.calendarItems)
      .where(eq(s.calendarItems.userId, userId));

    const width = summary.reduce((max, [label]) => Math.max(max, label.length), 0);
    console.log("\nSeeded rows");
    console.log("-".repeat(width + 10));
    let total = 0;
    for (const [label, count] of summary) {
      total += count;
      console.log(`  ${label.padEnd(width)}  ${String(count).padStart(6)}`);
    }
    console.log("-".repeat(width + 10));
    console.log(`  ${"TOTAL".padEnd(width)}  ${String(total).padStart(6)}`);

    const level = progressToNextLevel(totalXp);
    console.log(
      [
        "",
        `Window            ${START} → ${TODAY} (${DAYS} days)`,
        `calendar_items    ${calendarCount} rows across ${calendarSources} sources`,
        `XP                ${totalXp} → level ${level.level} (${Math.round(level.pct * 100)}% to ${level.level + 1})`,
        `Unresolved links  ${unresolvedLinks}`,
        `Run distance      ${(totalRunDistanceM / 1000).toFixed(1)} km logged`,
        `Bench best        ${benchBest} kg`,
        "",
      ].join("\n"),
    );
  } finally {
    await client.end();
  }
}

main(connectionString).catch((error) => {
  console.error("Seeding failed:");
  console.error(error);
  process.exit(1);
});
