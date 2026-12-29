import { CountUp } from "@/components/ui/count-up";
import { Suspense } from "react";
import { lens } from "@/config/modules";
import { ModuleHeader } from "@/components/module-scaffold";
import Link from "next/link";
import { Coffee, Coins, Sparkles, Swords } from "lucide-react";
import { PIECE } from "@/components/levels/pieces";
import { RankIcon } from "@/components/levels/rank-icon";
import { MomentList, MomentSwitch } from "@/components/moments/moment-list";
import { AddTreat, RestAll, TreatRow } from "@/components/levels/levels-ui";
import { ActButton } from "@/components/ui/act-button";
import { Card, CardHeader } from "@/components/ui/card";
import { Quote } from "@/components/ui/quote";
import { Meter, Rows } from "@/components/ui/rows";
import { requireUser } from "@/lib/auth";
import { addDays, shortDate, type DateString } from "@/lib/dates";
import { FOES } from "@/lib/duel";
import { AREAS, nextTitle, PERFECT_PER_FREE_DAY } from "@/lib/progress";
import { getMoments } from "@/lib/queries/moments";
import { getCaptured, getMissedDays, getProgress, getTreats } from "@/lib/queries/progress";
import { settle } from "@/lib/settle";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Levels" };

/** Missed days shown before the rest fold away. */
const RECENT = 3;

/** Whose day it is, in the order of FOES. */
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const More = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <details><summary className="min-h-11 cursor-pointer py-3 text-[0.9375rem] text-text-secondary">{label}</summary>{children}</details>
);

export default async function LevelsPage() {
  const user = await requireUser(), today = userToday(user.timezone);
  const [p, captured, missed, { treats, claims, covered }] = await Promise.all([getProgress(user.id), getCaptured(user.id), getMissedDays(user.id, today), getTreats(user.id, today)]);
  const next = nextTitle(p.level), day = (date: string) => shortDate(date, { relativeTo: today });
  const toPerfect = PERFECT_PER_FREE_DAY - (p.perfectDays % PERFECT_PER_FREE_DAY);

  const missedRow = (m: (typeof missed)[number]) => (
    <li key={m.date} className="flex min-h-14 items-center justify-between gap-3 py-1">
      <span className="min-w-0 text-[0.9375rem] font-medium">{day(m.date)}<span className="block truncate text-[0.8125rem] font-normal text-text-muted">{m.habits.join(", ")}</span></span>
      {p.freeDays > 0 ? <span className="shrink-0"><ActButton url="/api/free-days" method="POST" body={{ date: m.date }} aria-label={`Use a free day on ${day(m.date)}`}>Use one</ActButton></span> : null}
    </li>
  );

  const kinds = captured.filter(Boolean).length;

  return (
    <div className="panels space-y-4">
      <div>
        <ModuleHeader module={lens("levels")} />
        <Card className="cut-card relative mt-3 p-5">
          <RankIcon level={p.level} className="absolute top-4 right-3 size-28 text-accent" />
          <p className="text-[0.9375rem] text-text-secondary">{p.title}</p>
          <p className="font-display text-5xl font-bold"><span className="text-xl">Level</span> <span data-numeric><CountUp>{p.level}</CountUp></span></p>
          <p className="mt-1 mb-5 w-3/5 text-[0.8125rem] text-text-muted">{next ? `${next[1]} at level ${next[0]}` : "The highest title there is"}</p>
          <Meter filled={p.xpIntoLevel} of={p.xpForLevel} label={`Progress to level ${p.level + 1}`} />
          <p className="mt-2 text-[0.8125rem] text-text-secondary"><span data-numeric className="font-semibold text-text">{Math.max(0, p.xpForLevel - p.xpIntoLevel).toLocaleString("en-IN")}</span> XP to level {p.level + 1}</p>
        </Card>
        <Quote mood="level" seed={`${p.level}`} className="mt-4" />
      </div>

      <section>
        <CardHeader title="Four areas" />
        <ul className="space-y-4">
          {p.areas.map((a) => (
            <li key={a.area}>
              <p className="mb-1.5 flex items-baseline justify-between gap-2"><span className="text-[0.9375rem] font-semibold">{AREAS[a.area].label} <span data-numeric className="font-display">{a.level}</span></span><span data-numeric className="text-[0.8125rem] text-text-muted">{a.toNext.toLocaleString("en-IN")} XP to go</span></p>
              <Meter filled={Math.round(a.pct * 100)} of={100} label={`${AREAS[a.area].label}, to level ${a.level + 1}`} />
            </li>
          ))}
        </ul>
        <More label="What counts where"><dl className="space-y-2 text-[0.9375rem]">{p.areas.map((a) => <div key={a.area}><dt className="font-medium">{AREAS[a.area].label}</dt><dd className="text-[0.8125rem] text-text-muted">{AREAS[a.area].from}</dd></div>)}</dl></More>
      </section>

      <section>
        <CardHeader title="Captured" icon={Swords} action={<span data-numeric className="text-[0.8125rem] text-text-muted">{kinds} of {FOES.length} pieces</span>} />
        <ul className="grid grid-cols-7 gap-1.5">
          {FOES.map((foe, i) => {
            const Piece = PIECE[foe], won = captured[i] > 0;
            return (
              <li key={foe} className="text-center text-xs text-text-muted">
                <span className={`grid aspect-[4/5] place-items-center rounded-card ${won ? "bg-accent text-accent-ink" : "border border-dashed border-border-strong text-text-muted"}`}>
                  <Piece aria-hidden strokeWidth={won ? 1.75 : 1} className={won ? "size-7" : "size-6 opacity-60"} />
                </span>
                <span className="mt-1.5 block">{DAYS[i]}</span>
                {won ? <span data-numeric className="block font-semibold text-text">×{captured[i]}</span> : null}
                <span className="sr-only">{foe}, {won ? "captured" : "not captured yet"}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-[0.8125rem] text-text-muted">Finish every habit due on a day and that day&apos;s piece is yours.</p>
      </section>

      <section>
        <CardHeader title="Moments" icon={Sparkles} />
        <Suspense fallback={<p className="text-[0.9375rem] text-text-muted">Looking back…</p>}><Moments userId={user.id} today={today} /></Suspense>
        <MomentSwitch />
      </section>

      <section>
        <CardHeader title="Days off" icon={Coffee} />
        <p className="flex items-baseline gap-2"><strong data-numeric className="font-display text-3xl">{p.freeDays}</strong><span className="text-[0.9375rem] text-text-secondary">free day{p.freeDays === 1 ? "" : "s"} to cover one you missed</span></p>
        {covered.length || missed.length ? (
          <Rows className="mt-2">
            {covered.map((date) => <li key={date} className="flex min-h-14 items-center justify-between gap-3 py-1"><span className="text-[0.9375rem] font-medium">{day(date)}<span className="block text-[0.8125rem] font-normal text-good">Covered with a free day</span></span><ActButton url="/api/free-days" method="DELETE" body={{ date }} aria-label={`Undo the free day on ${day(date)}`}>Undo</ActButton></li>)}
            {missed.slice(0, RECENT).map(missedRow)}
          </Rows>
        ) : <p className="mt-2 text-[0.9375rem] text-text-muted">Nothing missed in the last two weeks.</p>}
        {missed.length > RECENT ? <More label={`${missed.length - RECENT} earlier`}><Rows>{missed.slice(RECENT).map(missedRow)}</Rows></More> : null}
        <More label="Ill or away?"><RestAll today={today} latest={addDays(today, 60)} /></More>
      </section>

      <section>
        <CardHeader title="Treats" icon={Coins} />
        <p className="flex items-baseline gap-2"><strong data-numeric className="font-display text-3xl">{p.coins.toLocaleString("en-IN")}</strong><span className="text-[0.9375rem] text-text-secondary">coins to spend on yourself</span></p>
        {treats.length ? <Rows className="mt-2">{treats.map((t) => <TreatRow key={t.id} treat={t} coins={p.coins} />)}</Rows> : <p className="mt-2 text-[0.9375rem] text-text-muted">Name something you enjoy and give it a price: an episode for 30, a takeaway for 150.</p>}
        <AddTreat />
        {claims.length ? (
          <details className="mt-3"><summary className="min-h-11 cursor-pointer py-3 text-[0.9375rem] text-text-secondary">Taken lately</summary>
            <Rows>{claims.map((c) => <li key={c.id} className="flex min-h-14 items-center justify-between gap-3 py-1"><span className="min-w-0 truncate text-[0.9375rem] font-medium">{c.name}<span className="block text-[0.8125rem] font-normal text-text-muted">{day(c.date)}, {c.cost} coins</span></span><ActButton url={`/api/rewards/claims/${c.id}`} method="DELETE" aria-label={`Undo ${c.name}`}>Undo</ActButton></li>)}</Rows>
          </details>
        ) : null}
      </section>

      <section><details className="-my-2">
        <summary className="flex min-h-11 cursor-pointer items-center text-base font-semibold">How it works</summary>
        <div className="mt-1 space-y-4 text-[0.9375rem] text-text-secondary">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>A habit earns 3 to 20 XP, depending on how hard you marked it. Part done earns part.</li>
            <li>Picking up a habit you had let slip earns half as much again.</li>
            <li>Every habit due that day done is a perfect day, worth 15 more.</li>
            <li>Tasks 8, workouts 25, challenge days 20, goal milestones 40, goals 100.</li>
            <li>Practice problems 10, focus and hobby time by the minute, journal entries 5.</li>
            <li>Missing a day never takes anything away.</li>
          </ul>
          <p><strong className="text-text">Pieces.</strong> Each weekday has its own. Tasks, challenges and a-few-times-a-week habits don&apos;t count here.</p>
          <p><strong className="text-text">Free days.</strong> One with every level, and one for every {PERFECT_PER_FREE_DAY} perfect days ({toPerfect} to go). Rest and free days never break a streak, but neither covers a strict challenge. If you did it and forgot to log it, open the habit and fill in that day.</p>
          <p><strong className="text-text">Coins.</strong> Every XP is also a coin, and spending them never lowers your level.</p>
        </div>
        <Link href="/habits" className="mt-2 inline-flex min-h-11 items-center text-[0.9375rem] text-accent hover:underline">Open habits</Link>
      </details></section>
    </div>
  );
}

/** Works out everything you hold, so the page doesn't wait for it. */
async function Moments({ userId, today }: { userId: string; today: DateString }) {
  const moments = await settle("moments", getMoments(userId, today));
  return (
    <>
      <p className="text-[0.9375rem] text-text-secondary">Streaks, titles, finished challenges, goals and projects, and each part of your story get the whole screen once.{moments?.length ? " Tap one to see it again." : " Seven days in a row is the first."}</p>
      {moments?.length ? <MomentList moments={moments.slice(0, 5)} /> : null}
      {moments && moments.length > 5 ? <More label={`${moments.length - 5} more`}><MomentList moments={moments.slice(5)} /></More> : null}
    </>
  );
}
