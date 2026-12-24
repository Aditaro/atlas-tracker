import { notFound } from "next/navigation";
import { TrendingUp } from "lucide-react";
import { EstimateChart } from "@/components/fitness/estimate-chart";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, CardHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import {
  formatKg,
  formatRecord,
  formatSet,
  formatWorkoutDate,
  PR_LABEL,
} from "@/lib/fitness/format";
import { MUSCLE_NAME, muscleSlug } from "@/lib/fitness/muscles";
import { REP_CAP } from "@/lib/fitness/onerm";
import { workSetsOf } from "@/lib/fitness/sets";
import { getExerciseDetail } from "@/lib/queries/fitness";
import { userToday } from "@/lib/queries/today";

export default async function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const detail = await getExerciseDetail(user.id, id);

  if (!detail) notFound();

  const { exercise, history, estimates, best, records, defaultMode } = detail;
  const today = userToday(user.timezone);

  // Newest first for reading; the libraries want oldest first, which is the
  // order `history` arrives in.
  // Indexed, not keyed by date: the same exercise can legitimately appear in
  // two workouts on one day, and both start at set index 0.
  const sessions = [...history]
    .reverse()
    .slice(0, 12)
    .map((session, index) => ({ session, key: `${session.date}-${index}` }));
  const otherRecords = records.filter((record) => record.kind !== "1rm");

  const muscles = [
    exercise.targetMuscle ? { name: exercise.targetMuscle, primary: true } : null,
    ...exercise.secondaryMuscles.map((name) => ({ name, primary: false })),
  ].filter((m): m is { name: string; primary: boolean } => m !== null);

  return (
    <div>
      <ModuleHeader
        module="fitness"
        title={exercise.name}
        back={{ href: "/fitness/exercises", label: "Exercises" }}
      />

      <p className="mt-1 text-sm text-text-muted">
        {[
          exercise.equipment,
          exercise.bodyPart,
          exercise.bodyweight ? "bodyweight" : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {best ? (
        <Card className="mt-4">
          <CardHeader title="Estimated 1RM" accent="body" icon={TrendingUp} />
          <p className="font-display text-3xl leading-none font-bold text-body">
            {formatKg(best.estimateKg)}
          </p>
          {/* Name the set behind it: "142.5 kg from 100×10" is a very
              different claim from "from 140×1". */}
          <p className="mt-1 text-xs text-text-muted">
            from {formatKg(best.weightKg)} × {best.reps} on{" "}
            {formatWorkoutDate(best.date, today)}
          </p>
          {estimates.length > 1 ? (
            <EstimateChart data={estimates} className="mt-3" />
          ) : null}
        </Card>
      ) : history.length > 0 ? (
        <Card className="mt-4">
          <p className="text-sm text-text-muted">
            No 1RM estimate yet — these sets are either unloaded or above{" "}
            {REP_CAP} reps, where an estimate says more about work capacity than
            about strength.
          </p>
        </Card>
      ) : null}

      {/*
        `1rm` is deliberately excluded: the card above computes it from the
        log, names the set it came from, and is therefore the authority. The
        stored `personal_records` row is a cache written at save time and can
        disagree — showing both is how you get "101.3 kg" and "99.8 kg" on one
        screen with no way to tell which is true.
      */}
      {otherRecords.length > 0 ? (
        <Card className="mt-3">
          <CardHeader title="Personal bests" accent="body" />
          <ul>
            {otherRecords.map((record) => (
              <li
                key={record.id}
                className="flex items-baseline justify-between gap-3 py-1"
              >
                <span className="text-sm text-text-secondary">
                  {PR_LABEL[record.kind]}
                </span>
                <span data-numeric className="text-sm font-medium">
                  {formatRecord(record.kind, record.value)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {muscles.length > 0 ? (
        <Card className="mt-3">
          <CardHeader title="Trains" accent="body" />
          <div className="flex flex-wrap gap-2">
            {muscles.map((muscle) => {
              const slug = muscleSlug(muscle.name);
              const label = slug ? MUSCLE_NAME[slug] : muscle.name;
              return (
                <span
                  key={muscle.name}
                  className={`rounded-full px-2.5 py-1 text-xs ${
                    muscle.primary
                      ? "bg-surface-3 text-text"
                      : "bg-surface-2 text-text-secondary"
                  }`}
                >
                  {label}
                </span>
              );
            })}
          </div>
        </Card>
      ) : null}

      {sessions.length > 0 ? (
        <>
          <h2 className="mt-6 mb-2 text-sm font-semibold text-text-secondary">
            Recent sessions
          </h2>
          <ul className="space-y-2">
            {sessions.map(({ session, key }) => {
              const mode = session.target?.mode ?? defaultMode;
              const perSide = session.target?.perSide ?? false;
              const done = workSetsOf(session.sets).filter((s) => s.completed);
              return (
                <li
                  key={key}
                  className="rounded-card border border-border bg-surface p-3"
                >
                  <p className="text-xs text-text-muted">
                    {formatWorkoutDate(session.date, today)}
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {done.map((set) => (
                      <li
                        key={set.setIndex}
                        data-numeric
                        className="text-sm text-text-secondary"
                      >
                        {formatSet(set, mode, perSide)}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {exercise.instructions.length > 0 ? (
        <Card className="mt-6">
          <CardHeader title="How to" accent="body" />
          <ol className="list-decimal space-y-1.5 pl-4 text-sm text-text-secondary">
            {exercise.instructions.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </Card>
      ) : null}
    </div>
  );
}
