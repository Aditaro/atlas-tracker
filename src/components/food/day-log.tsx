"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { newId } from "@/lib/ids";
import {
  macroSplit,
  NUTRIENT_LABEL,
  NUTRIENT_SHORT,
  NUTRIENT_UNIT,
  progressFor,
  scaleFood,
  type NutrientKey,
} from "@/lib/nutrition/macros";
import { describeFood } from "@/lib/nutrition/shared";
import type { EntryRow, FoodDay, FoodRow } from "@/lib/queries/nutrition";

/**
 * Today's food.
 *
 * Same contract as HabitsCard: the server render seeds the cache so the first
 * paint has no spinner, and every write returns the recomputed day — totals
 * are never guessed on the client, because a number that corrects itself a
 * moment later is worse than one that arrives a moment late.
 */

const GOALS = new Set<string>(["kcal", "proteinG", "carbsG", "fatG"]);

type FrequentFood = FoodRow & { uses: number; lastAmount: number };

export function DayLog({
  initial,
  frequent,
  date,
}: {
  initial: FoodDay;
  frequent: FrequentFood[];
  date: string;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const queryKey = ["food", "day", date] as const;
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey,
    queryFn: async (): Promise<FoodDay> => {
      const response = await fetch(`/api/food/day?date=${date}`);
      if (!response.ok) throw new Error("Could not load today");
      return response.json();
    },
    initialData: initial,
  });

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
      return body as FoodDay;
    },
    onSuccess: (day) => {
      setError(null);
      queryClient.setQueryData(queryKey, day);
      router.refresh(); // the goals above count this too
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const remove = useMutation({
    mutationFn: async (entryId: string) => {
      const response = await fetch(`/api/food/entries/${entryId}`, {
        method: "DELETE",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? "Could not remove that");
      return body as FoodDay;
    },
    onSuccess: (day) => {
      queryClient.setQueryData(queryKey, day);
      router.refresh();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const progress = progressFor(data.totals, data.targets);
  const kcal = progress.find((p) => p.key === "kcal")!;
  // Named once under the grid rather than repeated on every tile — four
  // copies of the same caveat reads as noise and stops being read.
  const incompleteFields = progress
    .filter((p) => p.incomplete && data.entries.length > 0)
    .map((p) => p.key as NutrientKey);
  const split = macroSplit(data.totals.totals);

  return (
    <div>
      {/* Whatever has a target is already in Daily goals above, so only the rest is counted here. */}
      {kcal.target ? null : <div className="mt-5 flex items-baseline gap-2">
        <p className="font-display text-4xl leading-none font-bold text-body">
          {Math.round(kcal.total)}
        </p>
        <p className="text-sm text-text-muted">
          kcal today
        </p>
      </div>}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {progress
          .filter((p) => p.key !== "kcal" && !(p.target != null && GOALS.has(p.key)) && !(p.incomplete && p.total === 0))
          .map((p) => (
            <NutrientTile key={p.key} progress={p} />
          ))}
      </div>

      {incompleteFields.length > 0 ? (
        <p className="mt-2 text-xs text-text-muted">
          Some of what you logged doesn&apos;t list {incompleteFields.map((key) => NUTRIENT_LABEL[key].toLowerCase()).join(", ")}, so the real number may be higher.
        </p>
      ) : null}

      {split ? (
        <p className="mt-2 text-xs text-text-muted">
          {Math.round(split.proteinG * 100)}% protein ·{" "}
          {Math.round(split.carbsG * 100)}% carbs ·{" "}
          {Math.round(split.fatG * 100)}% fat
          {split.coverage != null && split.coverage < 0.9
            ? ` — covering ${Math.round(split.coverage * 100)}% of the calories logged`
            : ""}
        </p>
      ) : null}

      {frequent.length > 0 ? (
        <Card className="mt-5">
          <CardHeader title="Log again" accent="body" />
          <div className="-mx-1 flex flex-wrap gap-2">
            {frequent.map((food) => (
              <button
                key={food.id}
                type="button"
                disabled={log.isPending}
                onClick={() => log.mutate({ food, amount: food.lastAmount })}
                className="rounded-full border border-border bg-surface-2 px-3 py-2 text-left text-xs hover:bg-surface-3 disabled:opacity-60"
              >
                <span className="block max-w-[12rem] truncate font-medium">
                  {food.name}
                </span>
                <span data-numeric className="block text-text-muted">
                  {food.lastAmount} {food.servingUnit} ·{" "}
                  {Math.round(scaleFood(food, food.lastAmount).kcal)} kcal
                </span>
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      <div className="mt-5 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-text-secondary">
          Today
        </h2>
        <Link
          href="/food/foods"
          className={buttonVariants({ variant: "surface", size: "sm" })}
        >
          <Plus className="size-4" />
          Log something
        </Link>
      </div>

      {data.entries.length === 0 ? (
        <Card className="mt-2">
          <EmptyState
            message="Nothing logged yet today."
            action={
              <Link
                href="/food/foods"
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                Pick from your foods
              </Link>
            }
          />
        </Card>
      ) : (
        <ul className="mt-2 space-y-2">
          {data.entries.map((entry) => (
            <EntryItem
              key={entry.id}
              entry={entry}
              onRemove={() => remove.mutate(entry.id)}
              busy={remove.isPending}
            />
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-critical">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function NutrientTile({
  progress,
}: {
  progress: ReturnType<typeof progressFor>[number];
}) {
  const key = progress.key as NutrientKey;
  return (
    <div className="rounded-card border border-border bg-surface p-3">
      <p className="text-[11px] text-text-muted">
        {NUTRIENT_LABEL[key]}
      </p>
      <p data-numeric className="mt-1 text-lg leading-none font-semibold">
        {/* A total that is missing contributions is a floor, and says so in
            one character rather than a sentence per tile. */}
        {progress.incomplete ? (
          <span
            className="mr-0.5 text-text-muted"
            title="At least this much — some items don't list it"
          >
            ≥
          </span>
        ) : null}
        {Math.round(progress.total)}
        <span className="ml-0.5 text-xs font-normal text-text-muted">
          {NUTRIENT_UNIT[key]}
        </span>
        {progress.target != null ? (
          <span className="ml-1 text-xs font-normal text-text-muted">
            / {Math.round(progress.target)}
          </span>
        ) : null}
      </p>

      {progress.fraction != null ? (
        <div
          className="mt-2 h-1 overflow-hidden rounded-full bg-surface-3"
          role="img"
          aria-label={`${Math.round(progress.fraction * 100)}% of target`}
        >
          <div
            className="h-full rounded-full bg-body"
            style={{ width: `${progress.fraction * 100}%` }}
          />
        </div>
      ) : null}

    </div>
  );
}

function EntryItem({
  entry,
  onRemove,
  busy,
}: {
  entry: EntryRow;
  onRemove: () => void;
  busy: boolean;
}) {
  const scaled = scaleFood(entry.food, entry.amount);

  return (
    <li className="flex items-center gap-3 rounded-card border border-border bg-surface p-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {describeFood(entry.food)}
        </span>
        <span data-numeric className="block truncate text-xs text-text-muted">
          {entry.amount} {entry.food.servingUnit}
          {" · "}
          {(["proteinG", "carbsG", "fatG"] as const)
            .filter((macro) => scaled[macro] != null)
            .map(
              (macro) =>
                `${Math.round(scaled[macro]!)}${NUTRIENT_SHORT[macro]}`,
            )
            .join(" ")}
        </span>
      </span>
      <span data-numeric className="shrink-0 text-sm text-text-secondary">
        {Math.round(scaled.kcal)}
      </span>
      <button
        type="button"
        onClick={onRemove}
        disabled={busy}
        aria-label={`Remove ${entry.food.name}`}
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg",
          "text-text-muted hover:bg-surface-2 hover:text-text disabled:opacity-60",
        )}
      >
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}
