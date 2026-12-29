"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { useDayLog } from "@/components/food/use-day-log";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { Row, Rows } from "@/components/ui/rows";
import { LOCALE } from "@/lib/dates";
import {
  macroSplit,
  NUTRIENT_LABEL,
  NUTRIENT_UNIT,
  progressFor,
  scaleFood,
  type NutrientKey,
} from "@/lib/nutrition/macros";
import { describeFood } from "@/lib/nutrition/shared";
import type { EntryRow, FoodDay, FoodRow } from "@/lib/queries/nutrition";

/** Today's food. */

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
  const { day: data, log, logging, error } = useDayLog(initial, date);

  const progress = progressFor(data.totals, data.targets);
  const kcal = progress.find((p) => p.key === "kcal")!;
  // Named once, under the list.
  const incompleteFields = progress
    .filter((p) => p.incomplete && data.entries.length > 0)
    .map((p) => p.key as NutrientKey);
  const split = macroSplit(data.totals.totals), share = (n: number) => `${Math.round(n * 100)}%`;
  // Whatever has a goal is already in Daily goals, so only the rest is counted here.
  const rest = progress.filter((p) => p.key !== "kcal" && !(p.target != null && GOALS.has(p.key)) && !(p.incomplete && p.total === 0) && data.entries.length > 0);

  return (
    <>
      {frequent.length > 0 ? (
        <section aria-label="Log again">
          <CardHeader title="Log again" />
          <div className="flex flex-wrap gap-2">
            {frequent.map((food) => (
              <button key={food.id} type="button" disabled={logging} onClick={() => log({ food, amount: food.lastAmount })} className="press min-h-11 max-w-full rounded-card bg-surface-2 px-3 py-1.5 text-left disabled:opacity-60">
                <span className="block truncate text-sm font-medium">{food.name}</span>
                <span data-numeric className="block text-xs text-text-muted">{food.lastAmount} {food.servingUnit}, {Math.round(scaleFood(food, food.lastAmount).kcal)} kcal</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="eaten">
        <header className="flex items-center justify-between gap-3">
          <h2 id="eaten" className="text-base font-semibold">Today{kcal.total > 0 && !kcal.target ? <span data-numeric className="ml-2 font-sans text-sm font-normal text-text-secondary">{Math.round(kcal.total).toLocaleString(LOCALE)} kcal</span> : null}</h2>
          <Link href="/food/foods" className={buttonVariants({ variant: "ghost", size: "sm", className: "-mr-3" })}><Plus className="size-4" aria-hidden />Log something</Link>
        </header>
        {data.entries.length === 0 ? <p className="text-sm text-text-secondary">Nothing logged yet today.</p> : <Rows className="-my-2">{data.entries.map((entry) => <EntryItem key={entry.id} entry={entry} />)}</Rows>}
        {error ? <p role="alert" className="mt-3 text-sm text-critical">{error}</p> : null}
      </section>

      {rest.length > 0 || split ? (
        <section aria-label="What else was in it">
          <CardHeader title="What else was in it" />
          <Rows className="-my-2">
            {rest.map((p) => (
              <li key={p.key} className="flex min-h-11 items-center justify-between gap-3 text-[0.9375rem]">
                <span>{NUTRIENT_LABEL[p.key]}</span>
                <span data-numeric className="font-semibold">{p.incomplete ? <span className="text-[0.8125rem] font-normal text-text-muted">at least </span> : null}{Math.round(p.total)} {NUTRIENT_UNIT[p.key]}{p.target != null ? <span className="text-[0.8125rem] font-normal text-text-muted"> of {Math.round(p.target)}</span> : null}</span>
              </li>
            ))}
          </Rows>
          {split ? (
            <p className="mt-4 text-[0.8125rem] text-text-muted">
              Calories came {share(split.proteinG)} from protein, {share(split.carbsG)} from carbs and {share(split.fatG)} from fat.{split.coverage != null && split.coverage < 0.9 ? ` That explains ${share(split.coverage)} of what you logged.` : ""}
            </p>
          ) : null}
          {incompleteFields.length > 0 ? (
            <p className="mt-1 text-[0.8125rem] text-text-muted">Some of what you logged doesn&apos;t list {incompleteFields.map((key) => NUTRIENT_LABEL[key].toLowerCase()).join(", ")}, so the real number may be higher.</p>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

function EntryItem({ entry }: { entry: EntryRow }) {
  const scaled = scaleFood(entry.food, entry.amount);
  return (
    <Row title={describeFood(entry.food)} detail={<span data-numeric>{entry.amount} {entry.food.servingUnit}{scaled.proteinG != null ? `, ${Math.round(scaled.proteinG)} g protein` : ""}</span>} end={<>{Math.round(scaled.kcal)} <span className="text-[0.8125rem] font-normal text-text-muted">kcal</span></>}>
      <ActButton icon="delete" url={`/api/food/entries/${entry.id}`} method="DELETE" ask={`Delete “${entry.food.name}”? It comes out of this day's food and totals.`} preview={entry.food.notes} aria-label={`Delete ${entry.food.name}`}>Delete</ActButton>
    </Row>
  );
}
