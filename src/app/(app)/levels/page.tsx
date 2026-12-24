import Link from "next/link";
import { Coffee, Coins, Shield, Sparkles, Swords } from "lucide-react";
import { PIECE } from "@/components/levels/pieces";
import { RankIcon } from "@/components/levels/rank-icon";
import { AddTreat, RestAll, TreatRow } from "@/components/levels/levels-ui";
import { XpBar } from "@/components/today/xp-bar";
import { ActButton } from "@/components/ui/act-button";
import { Card, CardHeader } from "@/components/ui/card";
import { Quote } from "@/components/ui/quote";
import { requireUser } from "@/lib/auth";
import { addDays, shortDate } from "@/lib/dates";
import { FOES } from "@/lib/duel";
import { AREAS, nextTitle, PERFECT_PER_FREE_DAY } from "@/lib/progress";
import { getCaptured, getMissedDays, getProgress, getTreats } from "@/lib/queries/progress";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Levels" };

/** Missed days shown before the rest fold away. */
const RECENT = 3;

const More = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-muted">{label}</summary>{children}</details>
);

export default async function LevelsPage() {
  const user = await requireUser(), today = userToday(user.timezone);
  const [p, captured, missed, { treats, claims, covered }] = await Promise.all([getProgress(user.id), getCaptured(user.id), getMissedDays(user.id, today), getTreats(user.id, today)]);
  const next = nextTitle(p.level), day = (date: string) => shortDate(date, { relativeTo: today });
  const toPerfect = PERFECT_PER_FREE_DAY - (p.perfectDays % PERFECT_PER_FREE_DAY);

  const missedRow = (m: (typeof missed)[number]) => (
    <li key={m.date} className="flex min-h-14 items-center justify-between gap-3 py-1">
      <span className="min-w-0 text-sm">{day(m.date)}<span className="block truncate text-xs text-text-muted">{m.habits.join(", ")}</span></span>
      {p.freeDays > 0 ? <ActButton url="/api/free-days" method="POST" body={{ date: m.date }} aria-label={`Use a free day on ${day(m.date)}`}>Use one</ActButton> : null}
    </li>
  );

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-2 pt-2"><Shield className="size-5 text-accent" aria-hidden /><h1 className="font-display text-3xl font-bold">Levels</h1></header>
      <Quote mood="level" seed={`${p.level}`} />

      <Card>
        <p className="flex items-center gap-2 font-display text-xl font-semibold"><RankIcon level={p.level} className="size-7" />{p.title}</p>
        <p className="mb-3 text-xs text-text-muted">{next ? `${next[1]} at level ${next[0]}` : "The highest title there is"}</p>
        <XpBar level={p.level} xpIntoLevel={p.xpIntoLevel} xpForLevel={p.xpForLevel} />
        <ul className="mt-5 space-y-4">
          {p.areas.map((a) => (
            <li key={a.area}>
              <p className="flex items-baseline justify-between gap-2 text-sm"><span className="font-medium">{AREAS[a.area].label}</span><span data-numeric className="text-xs text-text-muted">Level {a.level}, {a.toNext} XP to go</span></p>
              <span role="progressbar" aria-label={`${AREAS[a.area].label}, to level ${a.level + 1}`} aria-valuenow={Math.round(a.pct * 100)} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-3"><span className="grow-in block h-full rounded-full bg-accent" style={{ width: `${a.pct * 100}%` }} /></span>
            </li>
          ))}
        </ul>
        <More label="What counts where"><dl className="space-y-2 text-sm">{p.areas.map((a) => <div key={a.area}><dt className="font-medium">{AREAS[a.area].label}</dt><dd className="text-xs text-text-muted">{AREAS[a.area].from}</dd></div>)}</dl></More>
      </Card>

      <Card>
        <CardHeader title="Captured" icon={Swords} />
        <ul className="grid grid-cols-7 gap-1">
          {FOES.map((foe, i) => {
            const Piece = PIECE[foe];
            return (
              <li key={foe} className={`flex flex-col items-center gap-1 text-xs ${captured[i] ? "text-text" : "text-text-muted"}`}>
                <Piece aria-hidden strokeWidth={1.25} className={`size-8 ${captured[i] ? "" : "opacity-40"}`} />
                <span data-numeric>{captured[i]}</span><span className="sr-only">{foe}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-text-muted">Each weekday has its own opponent. Finish every habit due that day and its piece is yours to keep. Tasks, challenges and a-few-times-a-week habits don&apos;t count here.</p>
      </Card>

      <Card>
        <CardHeader title="Days off" icon={Coffee} />
        <p className="text-sm text-text-secondary"><strong data-numeric className="font-display text-2xl text-text">{p.freeDays}</strong> free day{p.freeDays === 1 ? "" : "s"} to use. You earn one with every level, and one for every {PERFECT_PER_FREE_DAY} perfect days ({toPerfect} to go).</p>
        {covered.length || missed.length ? (
          <ul className="mt-3 divide-y divide-border">
            {covered.map((date) => <li key={date} className="flex min-h-14 items-center justify-between gap-3 py-1"><span className="text-sm">{day(date)}<span className="block text-xs text-good">Covered with a free day</span></span><ActButton url="/api/free-days" method="DELETE" body={{ date }} aria-label={`Undo the free day on ${day(date)}`}>Undo</ActButton></li>)}
            {missed.slice(0, RECENT).map(missedRow)}
          </ul>
        ) : <p className="mt-2 text-sm text-text-muted">Nothing missed in the last two weeks.</p>}
        {missed.length > RECENT ? <More label={`${missed.length - RECENT} earlier`}><ul className="divide-y divide-border">{missed.slice(RECENT).map(missedRow)}</ul></More> : null}
        <More label="Ill or away?"><RestAll today={today} latest={addDays(today, 60)} /></More>
        <p className="text-xs text-text-muted">Did it but forgot to log it? Open the habit and fill in that day. Rest and free days never break a streak, but neither covers a strict challenge.</p>
      </Card>

      <Card>
        <CardHeader title="Treats" icon={Coins} />
        <p className="text-sm text-text-secondary"><strong data-numeric className="font-display text-2xl text-text">{p.coins.toLocaleString("en-IN")}</strong> coins. Every XP is also a coin, and spending them never lowers your level.</p>
        {treats.length ? <ul className="mt-3 divide-y divide-border">{treats.map((t) => <TreatRow key={t.id} treat={t} coins={p.coins} />)}</ul> : <p className="mt-2 text-sm text-text-muted">Name something you enjoy and give it a price: an episode for 30, a takeaway for 150, a new game for 1,000.</p>}
        <AddTreat />
        {claims.length ? (
          <details className="mt-3"><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-muted">Taken lately</summary>
            <ul className="divide-y divide-border">{claims.map((c) => <li key={c.id} className="flex min-h-14 items-center justify-between gap-3 py-1"><span className="min-w-0 truncate text-sm">{c.name}<span className="block text-xs text-text-muted">{day(c.date)}, {c.cost} coins</span></span><ActButton url={`/api/rewards/claims/${c.id}`} method="DELETE" aria-label={`Undo ${c.name}`}>Undo</ActButton></li>)}</ul>
          </details>
        ) : null}
      </Card>

      <Card className="py-2">
        <details>
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-text-secondary"><Sparkles className="size-4" aria-hidden />How you earn XP</summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-text-secondary">
          <li>A habit earns 3 to 20, depending on how hard you marked it. Part done earns part.</li>
          <li>Picking up a habit you had let slip earns half as much again.</li>
          <li>Every habit due that day done is a perfect day, worth 15 more.</li>
          <li>Tasks 8, workouts 25, challenge days 20, goal milestones 40, goals 100.</li>
          <li>Practice problems 10, focus and hobby time by the minute, journal entries 5.</li>
          <li>Missing a day never takes anything away.</li>
        </ul>
        <Link href="/habits" className="mt-3 inline-flex min-h-11 items-center text-sm text-accent hover:underline">Open habits</Link>
        </details>
      </Card>
    </div>
  );
}
