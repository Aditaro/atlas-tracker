/**
 * nutrition.ts — food you eat, and what it was made of.
 *
 * Deliberately NOT a food database. There is no barcode table, no imported
 * catalogue, no per-brand product tree: one person rotates a few dozen foods,
 * so the list is something you build once and then tap. That is the same
 * insight that makes the workout logger fast — most of what you do today, you
 * also did last week.
 *
 * Two decisions worth knowing about:
 *
 *  1. NUTRITION IS PER SERVING, NOT PER ENTRY. A food records its numbers
 *     against a reference amount (`serving_size` of `serving_unit`, e.g. 100
 *     g), and an entry records how much you had. Totals are computed by
 *     scaling. Storing absolutes per entry would mean correcting a food's
 *     numbers could never fix the history it was wrong in.
 *
 *  2. EVERY MACRO EXCEPT CALORIES IS NULLABLE. "I don't know the fibre in
 *     this" is a real answer, and storing 0 for it is a lie that silently
 *     drags a daily total down. src/lib/nutrition/macros.ts sums these as
 *     zero but reports which fields were incomplete, so the screen can say so.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, updatedAt, users } from "./shared";

/** Grams and kilocalories. Two decimals is finer than any label is honest to. */
const amount = () => numeric({ precision: 10, scale: 2, mode: "number" });

export const foods = pgTable(
  "foods",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** Optional — "Amul", "Tesco". Part of what makes two entries different. */
    brand: text(),
    /**
     * The amount the figures below describe. 100 for a per-100g food, 1 for a
     * per-piece one.
     */
    servingSize: amount().notNull().default(100),
    /** "g", "ml", "piece", "slice", "tbsp". Free text on purpose. */
    servingUnit: text().notNull().default("g"),

    /** The one figure you always know. */
    kcal: amount().notNull(),
    /** Null means UNKNOWN, never zero. See the file header. */
    proteinG: amount(),
    carbsG: amount(),
    fatG: amount(),
    fibreG: amount(),
    sugarG: amount(),

    notes: text(),
    /** Archived, never deleted — entries hang off this and are history. */
    archived: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("foods_user_idx").on(t.userId),
    index("foods_archived_idx").on(t.userId, t.archived),
    /*
     * Same name, different brand, is a different food.
     *
     * Indexed over `coalesce(brand, '')` rather than over `brand` directly.
     * Postgres treats NULLs as DISTINCT, so a plain (user, name, brand) index
     * does not constrain brandless foods at all — and brandless is the common
     * case, so "Chicken breast" could be added over and over. The API reports
     * a conflict that would never have fired. Same trap as
     * `exercises_builtin_name_uq`, which is why that one is partial.
     */
    uniqueIndex("foods_user_name_brand_uq").on(
      t.userId,
      t.name,
      sql`coalesce(${t.brand}, '')`,
    ),
  ],
);

/**
 * One thing you ate.
 *
 * No meal grouping: the question this module answers is "how much today", and
 * a breakfast/lunch/dinner column you never filter on is friction with no
 * reader. Add it when there is a question that needs it.
 */
export const foodEntries = pgTable(
  "food_entries",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    foodId: uuid()
      .notNull()
      .references(() => foods.id, { onDelete: "cascade" }),
    /** The day it counts for. */
    date: date({ mode: "string" }).notNull(),
    /** How much, in the food's own `serving_unit`. */
    amount: amount().notNull(),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("food_entries_user_date_idx").on(t.userId, t.date),
    index("food_entries_food_idx").on(t.foodId),
    index("food_entries_date_idx").on(t.date),
  ],
);

/**
 * What you're aiming at. One row per user; every field optional, because
 * "I only care about protein" is a legitimate way to use this.
 */
export const nutritionTargets = pgTable(
  "nutrition_targets",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kcal: amount(),
    proteinG: amount(),
    carbsG: amount(),
    fatG: amount(),
    fibreG: amount(),
    sugarG: amount(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("nutrition_targets_user_uq").on(t.userId)],
);

/** Something worth cooking again. Ingredients and method are plain text, one item per line. */
export const recipes = pgTable(
  "recipes",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    ingredients: text().notNull().default(""),
    method: text().notNull().default(""),
    link: text(),
    tags: text().array().notNull().default([]),
    servings: integer(),
    minutes: integer(),
    /** Per serving; null means unknown, never zero. */
    kcal: amount(),
    proteinG: amount(),
    carbsG: amount(),
    fatG: amount(),
    favourite: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("recipes_user_idx").on(t.userId)],
);

/** A whole day's totals, copied from another app. When a day has one, it replaces the sum of logged foods. */
export const macroDays = pgTable(
  "macro_days",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    kcal: amount(),
    proteinG: amount(),
    carbsG: amount(),
    fatG: amount(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("macro_days_user_date_uq").on(t.userId, t.date)],
);
