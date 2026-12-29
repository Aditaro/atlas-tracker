import Link from "next/link";
import { notFound } from "next/navigation";
import { Link2, Pencil } from "lucide-react";
import { MusclesWorked } from "@/components/fitness/body-figures";
import { SessionLogger } from "@/components/fitness/session-logger";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EFFORTS } from "@/lib/fitness/shared";
import { isUuid } from "@/lib/ids";
import { requireUser } from "@/lib/auth";
import { formatKg, formatSet, formatWorkoutDate } from "@/lib/fitness/format";
import { isWarmup } from "@/lib/fitness/sets";
import {
  getMuscleSets,
  getWorkoutDetail,
  getWorkoutNote,
  type WorkoutEntryView,
} from "@/lib/queries/fitness";
import { userToday } from "@/lib/queries/today";

export default async function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const [detail, written] = await Promise.all([getWorkoutDetail(user.id, id), isUuid(id) ? getWorkoutNote(user.id, id) : null]);

  if (!detail) notFound();

  const { workout, entries, volumeKg, setCount } = detail;
  const when = formatWorkoutDate(workout.date, userToday(user.timezone));

  /*
   * One route, two states. A session with no `ended_at` is still running, so
   * it renders as the logger; once finished it is history and renders as the
   * read view below. The history list links here either way, which is why
   * both live at one URL rather than at /fitness/[id] and /fitness/[id]/log.
   */
  if (!workout.endedAt) {
    return (
      <div>
        <ModuleHeader
          module="fitness"
          title={workout.name}
          back={{ href: "/fitness", label: "Fitness" }}
        />
        <p className="mt-1 text-sm text-text-muted">
          Started {/^(Today|Yesterday)$/.test(when) ? when.toLowerCase() : when}
        </p>
        <SessionLogger initial={detail} workoutId={workout.id} />
      </div>
    );
  }

  const load = await getMuscleSets(user.id, { workoutId: id });
  const effort = EFFORTS.find((e) => e.value === written?.effort)?.label, tags = written?.tags ?? [];

  return (
    <div className="panels space-y-4">
      <ModuleHeader
        module="fitness"
        title={workout.name}
        back={{ href: "/fitness", label: "Fitness" }}
        actions={
          <>
            <Link href={`/fitness/${id}/edit`} aria-label={`Edit ${workout.name}`} className={buttonVariants({ variant: "ghost", size: "icon" })}><Pencil className="size-[1.125rem]" aria-hidden /></Link>
            <ActButton icon="delete" url={`/api/fitness/workouts/${id}`} method="DELETE" goTo="/fitness" aria-label={`Delete ${workout.name}`}
              ask={`Delete “${workout.name}” from ${/^(Today|Yesterday)$/.test(when) ? when.toLowerCase() : when}?`} preview={workout.notes || entries.map((e) => e.exerciseName).join("\n")}>Delete</ActButton>
          </>
        }
      />

      <div>
        <p className="text-sm text-text-secondary">{when}{workout.durationMin ? `, ${workout.durationMin} min` : ""}</p>
        {effort || tags.length ? <p className="mt-0.5 text-sm text-text-muted">{[effort ? `Felt ${effort.toLowerCase()}` : null, tags.map((t) => `#${t}`).join(" ")].filter(Boolean).join(", ")}</p> : null}
      </div>

      {volumeKg > 0 || Object.keys(load).length ? (
        <div><Card className="cut-card space-y-4">
          {volumeKg > 0 ? (
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-text-secondary">
              <span data-numeric className="font-display text-4xl leading-none font-bold text-text">{formatKg(volumeKg)}</span>
              <span>total volume</span>{setCount ? <span>in {setCount} set{setCount === 1 ? "" : "s"}</span> : null}
            </p>
          ) : null}
          {Object.keys(load).length ? <MusclesWorked title="Muscles worked" load={load} max={6} /> : null}
        </Card></div>
      ) : null}

      {workout.notes ? (
        <section>
          <CardHeader title="What you wrote" />
          <p className="text-base leading-relaxed whitespace-pre-wrap">{workout.notes}</p>
        </section>
      ) : null}

      {entries.length ? (
        <section>
          <CardHeader title="Exercises" />
          <ul className="-my-3 divide-y divide-border">
            {entries.map((entry, index) => (
              <EntryCard
                key={entry.id}
                entry={entry}
                // A superset is drawn as a run: only the first member gets the
                // label, so a pair reads as one unit rather than two tags.
                leadsSuperset={
                  entry.supersetGroup != null &&
                  entries[index - 1]?.supersetGroup !== entry.supersetGroup
                }
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function EntryCard({
  entry,
  leadsSuperset,
}: {
  entry: WorkoutEntryView;
  leadsSuperset: boolean;
}) {
  /*
   * Number the WORK sets 1..n, and label warm-ups "W".
   *
   * Not `setIndex + 1`: that is a storage position, which starts wherever the
   * writer started it and counts the warm-ups. It renders the first working
   * set of a session with two warm-ups as "set 3".
   */
  let workNumber = 0;
  const labels = entry.sets.map((set) =>
    isWarmup(set) ? "W" : String(++workNumber),
  );

  return (
    <li className="py-3">
      {leadsSuperset ? <p className="flex items-center gap-1 text-xs text-text-muted"><Link2 className="size-3" aria-hidden />Superset</p> : null}
      <Link href={`/fitness/exercises/${entry.exerciseId}`} className="press flex min-h-11 items-center text-[0.9375rem] font-semibold">{entry.exerciseName}</Link>
      <ol className="grid grid-cols-2 gap-x-4 gap-y-1">
        {entry.sets.map((set, i) => (
          <li key={set.setIndex} className="flex items-baseline gap-2 text-sm">
            <span className="w-4 shrink-0 text-xs text-text-muted">{labels[i]}</span>
            <span data-numeric className={set.completed ? "" : "text-text-muted"}>{formatSet(set, entry.mode, entry.perSide)}{set.completed ? "" : ", not done"}</span>
          </li>
        ))}
      </ol>
      {entry.notes ? <p className="mt-2 text-[0.8125rem] text-text-muted">{entry.notes}</p> : null}
    </li>
  );
}
