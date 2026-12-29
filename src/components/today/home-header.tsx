import Link from "next/link";
import { RankIcon } from "@/components/levels/rank-icon";
import { MenuButton } from "@/components/shell/menu-drawer";
import { Quote } from "@/components/ui/quote";
import type { Mood } from "@/lib/lines";
import type { LoggingStreak } from "@/lib/queries/home";

const LETTER = ["S", "M", "T", "W", "T", "F", "S"];
const STAR = "M12 0 C13.6 8 16 10.4 24 12 C16 13.6 13.6 16 12 24 C10.4 16 8 13.6 0 12 C8 10.4 10.4 8 12 0 Z";

/** Where you stand, in one glance. A gap is just an empty day: nothing here is red and nothing scolds. */
export function HomeHeader({ greeting, date, streak, level, mood, seed }: { greeting: string; date: string; mood: Mood; seed: number; streak: LoggingStreak | null; level: { level: number; left: number; title: string; freeDays: number } | null }) {
  const today = streak?.week.at(-1);
  return (
    <header className="pt-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-text-muted">{date}</p>
          <h1 className="font-display text-3xl font-bold">{greeting}</h1>
        </div>
        <MenuButton />
      </div>
      {streak ? (
        <div className="mt-4 flex items-center gap-5">
          <p className="shrink-0">
            <span data-numeric className="streak-in block font-display text-4xl leading-none font-bold text-spark">{streak.current}</span>
            <span className="mt-1 block text-xs text-text-secondary">day{streak.current === 1 ? "" : "s"} in a row</span>
          </p>
          <ol className="grid flex-1 grid-cols-7 gap-1" aria-label="The last seven days">
            {streak.week.map((d, i) => (
              <li key={d.date} className="flex flex-col items-center gap-1.5 text-xs text-text-muted" aria-label={`${d.date}: ${d.logged ? "logged" : "nothing logged"}`}>
                <span aria-hidden className={d === today ? "font-semibold text-text" : ""}>{LETTER[new Date(`${d.date}T12:00:00Z`).getUTCDay()]}</span>
                <span aria-hidden className={`grid size-8 place-items-center rounded-full ${d.logged ? "bg-spark/15" : d === today ? "border border-dashed border-border-strong" : "bg-surface-2"}`}>
                  {d.logged ? <svg viewBox="0 0 24 24" className="pop-in size-3.5 fill-spark" style={{ animationDelay: `${i * 50}ms` }}><path d={STAR} /></svg> : null}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <p className="mt-2 text-xs text-text-muted">
        {
          streak ? (today?.logged ? (streak.current >= streak.best && streak.current > 1 ? "Your best run yet" : `Best run ${streak.best} day${streak.best === 1 ? "" : "s"}`) : streak.current ? "Log anything today to carry it on" : "Log anything to start a run") : null
        }
      </p>
      {level ? (
        <Link href="/levels" className="press inline-flex min-h-11 flex-wrap items-center gap-x-2 text-sm text-text-secondary hover:text-text">
          <span className="flex items-center gap-1.5 font-medium text-accent"><RankIcon level={level.level} className="size-4" />Level {level.level}, {level.title}</span>
          <span className="text-xs text-text-muted">{level.left} XP to go{level.freeDays ? ` · ${level.freeDays} free day${level.freeDays === 1 ? "" : "s"}` : ""}</span>
        </Link>
      ) : null}
      <Quote mood={mood} seed={seed} className="mt-1" />
    </header>
  );
}
