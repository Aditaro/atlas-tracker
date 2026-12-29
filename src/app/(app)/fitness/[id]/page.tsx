import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Link2, Pencil } from "lucide-react";
import { MusclesWorked } from "@/components/fitness/body-figures";
import { SessionLogger } from "@/components/fitness/session-logger";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  const today = userToday(user.timezone);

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
          {formatWorkoutDate(workout.date, today)} · in progress
        </p>
        <SessionLogger initial={detail} workoutId={workout.id} />
      </div>
    );
  }

  const load = await getMuscleSets(user.id, { workoutId: id });
  const day = formatWorkoutDate(workout.date, today);

  return (
    <div>
      <ModuleHeader
        module="fitness"
        title={workout.name}
        back={{ href: "/fitness", label: "Fitness" }}
        actions={
          <>
            <Link href={`/fitness/${id}/edit`} aria-label={`Edit ${workout.name}`} className={buttonVariants({ variant: "ghost", size: "icon" })}><Pencil className="size-[1.125rem]" aria-hidden /></Link>
            <ActButton icon="delete" url={`/api/fitness/workouts/${id}`} method="DELETE" goTo="/fitness" aria-label={`Delete ${workout.name}`}
              ask={`Delete “${workout.name}” from ${/^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : day}?`} preview={workout.notes || entries.map((e) => e.exerciseName).join("\n")}>Delete</ActButton>
          </>
        }
      />

      <p className="mt-1 text-sm text-text-muted">
        {[
          day,
          workout.durationMin ? `${workout.durationMin} min` : null,
          setCount ? `${setCount} set${setCount === 1 ? "" : "s"}` : null,
          EFFORTS.find((e) => e.value === written?.effort)?.label,
          ...(written?.tags ?? []).map((t) => `#${t}`),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {Object.keys(load).length ? <Card className="mt-3 py-3"><MusclesWorked title="Muscles worked" load={load} max={8} /></Card> : null}

      {volumeKg > 0 ? (
        <p className="mt-3 font-display text-3xl leading-none font-bold text-body">
          {formatKg(volumeKg)}
          <span className="ml-2 text-xs font-normal text-text-muted">
            total volume
          </span>
        </p>
      ) : null}

      {workout.notes ? (
        <Card className="mt-4">
          <p className="text-base leading-relaxed whitespace-pre-wrap">{workout.notes}</p>
        </Card>
      ) : null}

      <ul className="mt-4 space-y-2">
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
  const done = entry.sets.filter((set) => set.completed);
  const skipped = entry.sets.length - done.length;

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
    <li className="rounded-card border border-border bg-surface p-3">
      {leadsSuperset ? (
        <p className="mb-1.5 flex items-center gap-1 text-[11px] text-text-muted">
          <Link2 className="size-3" />
          Superset
        </p>
      ) : null}

      <Link
        href={`/fitness/exercises/${entry.exerciseId}`}
        className="tap flex items-center gap-2 text-sm font-medium hover:text-body"
      >
        <span className="min-w-0 flex-1 truncate">{entry.exerciseName}</span>
        <ChevronRight className="size-4 shrink-0 text-text-muted" />
      </Link>

      <ol className="mt-2 space-y-1">
        {entry.sets.map((set, i) => (
          <li
            key={set.setIndex}
            className="flex items-baseline gap-2 text-sm"
          >
            <span className="w-6 shrink-0 text-xs text-text-muted">
              {labels[i]}
            </span>
            <span
              data-numeric
              className={
                set.completed ? "text-text-secondary" : "text-text-muted"
              }
            >
              {formatSet(set, entry.mode, entry.perSide)}
            </span>
            {/* Never ticked. Stated plainly, not scolded — the row is grey,
                the same as any other unremarkable fact. */}
            {!set.completed ? (
              <span className="text-xs text-text-muted">not done</span>
            ) : null}
          </li>
        ))}
      </ol>

      {entry.notes ? (
        <p className="mt-2 text-xs text-text-muted">{entry.notes}</p>
      ) : null}

      {skipped > 0 ? (
        <p className="mt-2 text-xs text-text-muted">
          {skipped} set{skipped === 1 ? "" : "s"} left unlogged
        </p>
      ) : null}
    </li>
  );
}
