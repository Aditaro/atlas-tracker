import Link from "next/link";
import { ActiveStudyTimer } from "@/components/study/active-study-timer";
import { DeleteStudySession, DeleteTimerMode } from "@/components/study/delete-buttons";
import { presetShape } from "@/components/study/preset-shape";
import { StartStudySession } from "@/components/study/start-session";
import { CardHeader } from "@/components/ui/card";
import { Row, Rows } from "@/components/ui/rows";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { getActiveStudySession, getRecentStudySessions, getStudyPresets } from "@/lib/queries/study";

export const metadata = { title: "Study" };

const named = (method: string) => method[0].toUpperCase() + method.slice(1);

export default async function StudyPage() {
  const user = await requireUser();
  const [presets, active, recent] = await Promise.all([getStudyPresets(user.id), getActiveStudySession(user.id), getRecentStudySessions(user.id)]);
  return (
    <div className="panels space-y-4">
      <ModuleHeader module="study" title="Study" />
      {active ? <ActiveStudyTimer session={active} /> : <StartStudySession presets={presets} />}
      <section>
        <CardHeader title="Timer modes" action={<Link href="/study/presets/new" aria-label="New timer mode" className="tap text-sm font-medium text-accent">New</Link>} />
        {presets.length
          ? <Rows>{presets.map((preset) => <Row key={preset.id} title={preset.name} detail={presetShape(preset)}><DeleteTimerMode id={preset.id} name={preset.name} /></Row>)}</Rows>
          : <p className="text-[0.9375rem] text-text-secondary">Save the way you actually study, with its breaks, and start it in one tap.</p>}
      </section>
      {recent.length ? (
        <section>
          <CardHeader title="Recent sessions" />
          <Rows>{recent.map((session) => <Row key={session.id} title={session.intention} detail={`${named(session.method ?? "study")}${session.status === "cancelled" ? ", ended early" : ""}`} end={`${Math.round(session.focusSecondsElapsed / 60)}m`}><DeleteStudySession id={session.id} intention={session.intention} preview={session.checkinNextStep} /></Row>)}</Rows>
        </section>
      ) : null}
    </div>
  );
}
