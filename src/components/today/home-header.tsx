import Link from "next/link";
import { RankIcon } from "@/components/levels/rank-icon";
import { MenuButton } from "@/components/shell/menu-drawer";
import { CountUp } from "@/components/ui/count-up";
import { Quote } from "@/components/ui/quote";
import type { Mood } from "@/lib/lines";
import type { LoggingStreak } from "@/lib/queries/home";
import { STAR } from "@/lib/star";

const LETTER = ["S", "M", "T", "W", "T", "F", "S"];

/** Where you stand, in one glance. A gap is just an empty day: nothing here is red and nothing scolds. */
export function HomeHeader({ greeting, date, streak, level, mood, seed }: { greeting: string; date: string; mood: Mood; seed: number; streak: LoggingStreak | null; level: { level: number; left: number; title: string; freeDays: number } | null }) {
  const today = streak?.week.at(-1);
  return (
    <header className="pt-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.8125rem] text-text-muted">{date}</p>
          <h1 className="font-display text-2xl font-semibold">{greeting}</h1>
        </div>
        <MenuButton />
      </div>
      {streak ? (
        <div className="mt-5 flex items-end gap-6">
          <p className="shrink-0">
            <span data-numeric className="block font-display text-[3.5rem] leading-[0.85] font-bold text-spark"><CountUp>{streak.current}</CountUp></span>
            <span className="mt-2 block text-[0.8125rem] text-text-secondary">day{streak.current === 1 ? "" : "s"} in a row</span>
          </p>
          <ol className="grid flex-1 grid-cols-7 gap-1" aria-label="The last seven days">
            {streak.week.map((d, i) => (
              <li key={d.date} className="flex flex-col items-center gap-2 text-xs text-text-muted" aria-label={`${d.date}: ${d.logged ? "logged" : "nothing logged"}`}>
                {/* Lit, or only its outline. */}
                <svg aria-hidden viewBox="-1 -1 26 26" strokeWidth={1.5} style={{ animationDelay: `${i * 90}ms` }} className={`size-7 ${d.logged ? "pop-in fill-spark" : d === today ? "fill-none stroke-spark" : "fill-none stroke-border-strong"}`}><path d={STAR} /></svg>
                <span aria-hidden className={d === today ? "font-semibold text-text" : ""}>{LETTER[new Date(`${d.date}T12:00:00Z`).getUTCDay()]}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <p className="mt-3 text-[0.8125rem] text-text-muted">
        {
          streak ? (today?.logged ? (streak.current >= streak.best && streak.current > 1 ? "Your best run yet" : `Best run ${streak.best} day${streak.best === 1 ? "" : "s"}`) : streak.current ? "Log anything today to carry it on" : "Log anything to start a run") : null
        }
      </p>
      {level ? (
        <Link href="/levels" className="press inline-flex min-h-11 flex-wrap items-center gap-x-2 text-[0.8125rem] text-text-secondary hover:text-text">
          <span className="flex items-center gap-1.5"><RankIcon level={level.level} className="size-4" />Level {level.level}, {level.title}</span>
          <span className="text-text-muted">{level.left} XP to go{level.freeDays ? `, ${level.freeDays} free day${level.freeDays === 1 ? "" : "s"}` : ""}</span>
        </Link>
      ) : null}
      <Quote mood={mood} seed={seed} className="mt-1 text-[0.8125rem]" />
    </header>
  );
}
