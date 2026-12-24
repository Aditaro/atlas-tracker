"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Search } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { newId } from "@/lib/ids";
import { NUTRIENT_SHORT, scaleFood } from "@/lib/nutrition/macros";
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
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<FoodRow | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);

  const log = useMutation({
    mutationFn: async (vars: { food: FoodRow; amount: number }) => {
      const response = await fetch("/api/food/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: newId(),
          foodId: vars.food.id,
          date,
          amount: vars.amount,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? "Could not log that");
      return body;
    },
    onSuccess: () => {
      setOpen(null);
      router.push("/food");
      router.refresh();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const visible = search.trim()
    ? foods.filter((food) =>
        describeFood(food).toLowerCase().includes(search.trim().toLowerCase()),
      )
    : foods;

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
          className="h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none"
        />
      </div>

      {visible.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            message={
              foods.length === 0
                ? "No foods yet. Add the things you eat often — after a couple of weeks this list is most of your diet, and logging is two taps."
                : "Nothing matches that."
            }
            action={
              foods.length === 0 ? (
                <Link href="/food/new" className={buttonVariants({ variant: "primary", size: "sm" })}>
                  <Plus className="size-4" />
                  Add a food
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <ul className="mt-4 space-y-2">
          {visible.map((food) => (
            <li key={food.id}>
              {/*
                Two targets per row, because there are two things you do with
                a food: log it, and correct it. Logging is the big one and
                takes the whole row; editing is a small deliberate act and
                takes the pencil. Before this, the edit page had no way in at
                all — and an archived food could never be restored.
              */}
              <div className="flex items-stretch gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!logging) {
                      router.push(`/food/foods/${food.id}`);
                      return;
                    }
                    setOpen(food);
                    setAmount(String(food.servingSize));
                    setError(null);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-card border border-border bg-surface p-3 text-left transition-colors hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {describeFood(food)}
                      {food.archived ? (
                        <span className="ml-2 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-text-muted">
                          Archived
                        </span>
                      ) : null}
                    </span>
                    <span data-numeric className="block truncate text-xs text-text-muted">
                      {Math.round(food.kcal)} kcal {describeServing(food)}
                      {food.proteinG != null
                        ? ` · ${Math.round(food.proteinG)}${NUTRIENT_SHORT.proteinG}`
                        : ""}
                    </span>
                  </span>
                </button>

                <Link
                  href={`/food/foods/${food.id}`}
                  aria-label={`Edit ${food.name}`}
                  className="flex w-11 shrink-0 items-center justify-center rounded-card border border-border bg-surface text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
                >
                  <Pencil className="size-4" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-card border border-border bg-surface p-4">
            <p className="text-sm font-medium">{describeFood(open)}</p>
            <p data-numeric className="mt-0.5 text-xs text-text-muted">
              {Math.round(open.kcal)} kcal {describeServing(open)}
            </p>

            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium">
                How much? ({open.servingUnit})
              </span>
              <input
                autoFocus
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                data-numeric
                className="h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm focus:border-border-strong focus:outline-none"
              />
            </label>

            {Number(amount) > 0 ? (
              <p data-numeric className="mt-2 text-xs text-text-muted">
                {Math.round(scaleFood(open, Number(amount)).kcal)} kcal
              </p>
            ) : null}

            {error ? (
              <p role="alert" className="mt-2 text-xs text-critical">
                {error}
              </p>
            ) : null}

            <div className="mt-4 flex gap-2">
              <Button
                variant="primary"
                className="flex-1"
                disabled={!(Number(amount) > 0) || log.isPending}
                onClick={() => log.mutate({ food: open, amount: Number(amount) })}
              >
                {log.isPending ? "Logging…" : "Log it"}
              </Button>
              <Button variant="ghost" onClick={() => setOpen(null)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
