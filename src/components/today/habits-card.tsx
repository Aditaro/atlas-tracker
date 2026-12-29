"use client";

import Link from "next/link";
import { HabitRow } from "@/components/today/habit-row";
import { useHabitsCard, type TodayPayload } from "@/components/today/use-habits-card";
import { Quote } from "@/components/ui/quote";
import { StarBurst } from "@/components/ui/star-burst";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader, EmptyState } from "@/components/ui/card";
import { Rows } from "@/components/ui/rows";
import { MODULES } from "@/config/modules";
import { lineSeed } from "@/lib/lines";
import { titleFor } from "@/lib/progress";

/** Habits for today, tappable. */
export function HabitsCard({
  initial,
  today,
  userId,
  hide,
}: {
  initial: TodayPayload;
  today: string;
  userId: string;
  /** `habit:<id>` for each one not to show here. */
  hide?: ReadonlySet<string>;
}) {
  const { habits, ordered, remaining, countedTotal, celebrate, reached, cheer, queuedChanges, save, rest, restPending, failed } =
    useHabitsCard({ initial, today, userId, hide });

  return (
    <section aria-label="Habits">
        <CardHeader
          title="Habits"
          icon={MODULES.habits.icon}
          accent="habits"
          action={
            habits.length > 0 ? (
              <div className="flex items-center gap-2">
                <span className={`relative text-[0.8125rem] ${remaining === 0 ? "font-medium text-spark" : "text-text-muted"}`}>
                  {countedTotal === 0 ? "Resting today" : remaining === 0 ? "All done today" : `${countedTotal - remaining} of ${countedTotal}`}
                  <StarBurst play={celebrate} />
                </span>
                <Link href="/habits" className="tap text-[0.8125rem] text-accent hover:underline">Open</Link>
              </div>
            ) : null
          }
        />

        {habits.length === 0 ? (
          <EmptyState
            icon={MODULES.habits.icon}
            family="habits"
            message="No habits yet. Pick one thing you want to do more often."
            action={
              <Link
                href="/habits/new"
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                {MODULES.habits.emptyAction}
              </Link>
            }
          />
        ) : (
          <Rows>
            {ordered.map((habit) => (
              <HabitRow
                key={habit.id}
                data={habit}
                onSave={(value) => save(habit, value)}
                onRest={(on) => rest({ habitId: habit.id, rest: on })}
              />
            ))}
          </Rows>
        )}

      {remaining > 1 && habits.every((h) => h.progress === 0 && !h.resting) ? (
        <button type="button" disabled={restPending} onClick={() => rest({ rest: true })} className="mt-1 min-h-11 text-[0.8125rem] text-text-muted underline">Day off? Rest them all</button>
      ) : null}
      {reached ? (
        <div role="status" className="pop-in relative mt-2 flex items-center justify-between gap-3 rounded-card bg-spark/15 p-3 text-sm">
          <StarBurst play={reached} big />
          <span><strong className="font-semibold">Level {reached}, {titleFor(reached)}.</strong> You earned a free day.
            <Quote mood="level" seed={`${reached}`} className="mt-1" />
          </span>
          <Link href="/levels" className="tap shrink-0 text-accent hover:underline">See</Link>
        </div>
      ) : cheer ? <div role="status"><Quote mood={cheer} seed={lineSeed()} className="mt-3" /></div> : null}
      {failed ? (
        <p role="alert" className="mt-2 text-[0.8125rem] text-critical">
          That didn&apos;t save. Check your connection and tap again.
        </p>
      ) : null}
      {queuedChanges > 0 ? (
        <p className="mt-2 text-[0.8125rem] text-text-muted" role="status">
          {queuedChanges} habit {queuedChanges === 1 ? "change" : "changes"} waiting to sync.
        </p>
      ) : null}
    </section>
  );
}
