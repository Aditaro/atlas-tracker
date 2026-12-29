import { notFound } from "next/navigation";
import { EstimateChart } from "@/components/fitness/estimate-chart";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, CardHeader } from "@/components/ui/card";
import { Row, Rows } from "@/components/ui/rows";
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
import { shortDate } from "@/lib/dates";
import { changeIn } from "@/lib/measure-chart";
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

  const muscle = (name: string) => { const slug = muscleSlug(name); return slug ? MUSCLE_NAME[slug] : name; };
  const helpers = exercise.secondaryMuscles.map((name) => muscle(name).toLowerCase());
  const change = changeIn(estimates.map((e) => ({ date: e.date, value: Math.round(e.estimateKg * 10) / 10 })), "all", "kg", today);

  return (
    <div className="panels space-y-4">
      <ModuleHeader
        module="fitness"
        title={exercise.name}
        back={{ href: "/fitness/exercises", label: "Exercises" }}
      />

      <p className="text-sm text-text-secondary first-letter:uppercase">{[exercise.equipment, exercise.bodyPart].filter(Boolean).join(", ")}</p>

      {best ? (
        <div><Card className="cut-card">
          <h2 className="font-sans text-[0.8125rem] text-text-secondary">Estimated 1RM</h2>
          <p data-numeric className="font-display text-4xl leading-tight font-bold">{formatKg(best.estimateKg)}</p>
          {/* Name the set behind it: "142.5 kg from 100×10" is a very different claim from "from 140×1". */}
          <p className="text-[0.8125rem] text-text-muted">from {formatKg(best.weightKg)} × {best.reps}, {shortDate(best.date, { relativeTo: today })}</p>
          {estimates.length > 1 ? <><h3 className="mt-5 mb-1 text-base font-semibold first-letter:uppercase">{change}</h3><EstimateChart data={estimates} /></> : null}
        </Card></div>
      ) : history.length > 0 ? (
        <p className="text-sm text-text-secondary">No 1RM estimate yet. It needs a set with weight on it and {REP_CAP} reps or fewer.</p>
      ) : null}

      {exercise.targetMuscle || helpers.length ? (
        <section>
          <CardHeader title="Trains" />
          <p className="text-[0.9375rem]">{exercise.targetMuscle ? muscle(exercise.targetMuscle) : null}{helpers.length ? <span className="text-text-secondary">{exercise.targetMuscle ? ", with help from " : ""}{helpers.join(", ")}</span> : null}</p>
        </section>
      ) : null}

      {/*
        `1rm` is left out: the card above works it out from the log and names the set it came from. The stored row is a
        copy made when a set was saved and can disagree, and two answers on one screen can't both be right.
      */}
      {otherRecords.length > 0 ? (
        <section>
          <CardHeader title="Personal bests" />
          <Rows className="-my-2">{otherRecords.map((record) => <Row key={record.id} title={<span className="block truncate first-letter:uppercase">{PR_LABEL[record.kind]}</span>} end={formatRecord(record.kind, record.value)} />)}</Rows>
        </section>
      ) : null}

      {sessions.length > 0 ? (
        <section>
          <CardHeader title="Recent sessions" />
          <Rows className="-my-3">
            {sessions.map(({ session, key }) => (
              <li key={key} className="py-3">
                <p className="text-[0.8125rem] text-text-muted">{formatWorkoutDate(session.date, today)}</p>
                <p data-numeric className="text-[0.9375rem]">{workSetsOf(session.sets).filter((s) => s.completed).map((set) => formatSet(set, session.target?.mode ?? defaultMode, session.target?.perSide ?? false)).join(", ") || "Nothing finished"}</p>
              </li>
            ))}
          </Rows>
        </section>
      ) : null}

      {exercise.instructions.length > 0 ? (
        <section>
          <CardHeader title="How to" />
          <ol className="list-decimal space-y-2 pl-5 text-[0.9375rem] leading-relaxed text-text-secondary">
            {exercise.instructions.map((step, i) => <li key={i}>{step}</li>)}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
