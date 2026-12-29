"use client";

import Link from "next/link";
import { Pencil, Plus, Search } from "lucide-react";
import { useFoodList } from "@/components/food/use-food-list";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { Rows } from "@/components/ui/rows";
import { Sheet } from "@/components/ui/sheet";
import { MODULES } from "@/config/modules";
import { LOCALE } from "@/lib/dates";
import { scaleFood } from "@/lib/nutrition/macros";
import { describeFood, describeServing } from "@/lib/nutrition/shared";
import type { FoodRow } from "@/lib/queries/nutrition";

/**
 * Your foods, and the amount you usually have of each.
 *
 * Doubles as the "log something" screen: tapping a food opens an amount, and
 * the amount is prefilled with the serving size so the common case is two
 * taps. Browsing a list you built is faster than searching a database of three
 * million products, which is the whole bet this module makes.
 */
export function FoodList({
  foods,
  date,
  logging,
}: {
  foods: FoodRow[];
  date: string;
  /** When true, tapping a food logs it. Otherwise it opens for editing. */
  logging: boolean;
}) {
  const { search, setSearch, visible, open, choose, close, amount, setAmount, log, pending, error } = useFoodList({ foods, date, logging });

  return (
    <div>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search your foods"
          aria-label="Search your foods"
          className="h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-base"
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={MODULES.food.icon}
          family="body"
          message={foods.length === 0 ? "No foods yet. Add the things you eat often, and logging one is two taps." : "Nothing matches that."}
          action={foods.length === 0 ? <Link href="/food/new" className={buttonVariants()}><Plus className="size-4" aria-hidden />Add a food</Link> : undefined}
        />
      ) : (
        <Rows className="mt-3">
          {visible.map((food) => (
            // Two things you do with a food: log it, which takes the whole row, and correct it, which is the pencil.
            <li key={food.id} className="flex items-center gap-1">
              <button type="button" onClick={() => choose(food)} className="press min-h-14 min-w-0 flex-1 py-2 text-left">
                <span className="block truncate text-[0.9375rem] font-medium">{describeFood(food)}</span>
                <span data-numeric className="block truncate text-[0.8125rem] text-text-muted">{food.archived ? "Archived, " : ""}{Math.round(food.kcal)} kcal {describeServing(food)}</span>
              </button>
              <Link href={`/food/foods/${food.id}`} aria-label={`Edit ${food.name}`} className={buttonVariants({ variant: "ghost", size: "icon", className: "shrink-0" })}><Pencil className="size-[1.125rem]" aria-hidden /></Link>
            </li>
          ))}
        </Rows>
      )}

      {open ? (
        <Sheet label={`Log ${open.name}`} onClose={close} className="mb-4">
          <div className="p-4">
            <h2 className="font-display text-xl font-bold">{describeFood(open)}</h2>
            <p data-numeric className="text-sm text-text-muted">
              {Math.round(open.kcal)} kcal {describeServing(open)}
            </p>

            <label className="mt-4 block">
              <span className="block text-sm font-medium">
                How much? ({open.servingUnit})
              </span>
              <input
                autoFocus
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                data-numeric
                onFocus={(event) => event.target.select()}
                className={cn(INPUT_CLASS, "h-12 text-lg font-medium")}
              />
            </label>

            <p data-numeric className="mt-3 h-8 font-display text-2xl font-bold">{Number(amount) > 0 ? `${Math.round(scaleFood(open, Number(amount)).kcal).toLocaleString(LOCALE)} kcal` : null}</p>
            <FormError error={error} />

            <div className="mt-4 flex gap-2">
              <Button
                variant="primary"
                className="flex-1"
                disabled={!(Number(amount) > 0) || pending}
                onClick={() => log({ food: open, amount: Number(amount) })}
              >
                {pending ? "Logging…" : "Log it"}
              </Button>
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
            </div>
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}
