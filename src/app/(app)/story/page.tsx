import { lens } from "@/config/modules";
import { ModuleHeader } from "@/components/module-scaffold";
import Link from "next/link";
import { Check, Repeat } from "lucide-react";
import { ART } from "@/components/story/art";
import { movesOf } from "@/components/story/moves";
import { LastBlow, Living } from "@/components/story/scenes";
import { Scene } from "@/components/story/sprite";
import { HealthBar } from "@/components/today/health-bar";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { STORIES } from "@/content/story";
import { requireUser } from "@/lib/auth";
import { getUserPreferences } from "@/lib/queries/settings";
import { getOpened, getStory, getStoryPlaces, type StoryNow } from "@/lib/queries/story";
import { userToday } from "@/lib/queries/today";
import { arcOf, BOSS_XP, CHAPTER_DAYS, TRY_DAYS } from "@/lib/story/rules";
import { daysText, lineOf } from "@/lib/story/says";
import { STORY_IDS, type Scene as SceneText, type StoryId } from "@/lib/story/types";

export const metadata = { title: "Story" };

export default async function StoryPage({ searchParams }: { searchParams: Promise<{ change?: string }> }) {
  const user = await requireUser(), today = userToday(user.timezone);
  const { story, now } = await getStory(user.id, today);
  if (now && (await searchParams).change === undefined) {
    return (
      <div className="space-y-8">
        <div>
          <ModuleHeader module={lens("story")} title={STORIES[now.id].title} actions={<Link href="/story?change" className={buttonVariants({ variant: "surface", size: "sm" })}><Repeat className="size-4" aria-hidden />Change story</Link>} />
          <p className="mt-1 text-[0.9375rem] text-pretty text-text-secondary">{STORIES[now.id].rule}</p>
        </div>
        <Reading now={now} opened={await getOpened(user.id, now.id)} today={today} />
      </div>
    );
  }
  const [places, { look }] = await Promise.all([getStoryPlaces(user.id), getUserPreferences(user.id)]);
  return (
    <div className="space-y-6">
      <div>
        {now ? <ModuleHeader title="Change story" back={{ href: "/story", label: STORIES[now.id].title }} /> : <ModuleHeader module={lens("story")} title="Story" />}
        <p className="mt-1 text-[0.9375rem] text-pretty text-text-secondary">{now ? "Switch whenever you like. Your place in each one is kept." : "Pick one to follow. A new chapter opens about once a week, and every fourth ends in a boss that your habits wear down. You never lose anything, and you can switch whenever you like."}</p>
      </div>
      <Choose places={places} current={now?.id} />
      {now ? (
        <section aria-label="Other choices" className="divide-y divide-border border-y border-border">
          <div className="flex min-h-14 items-center justify-between gap-3 text-[0.9375rem]">
            <p>{look ? "Atlas wears this story’s colours." : "Atlas has its plain look."}</p>
            <ActButton url="/api/story" method="POST" body={{ action: "look", on: !look }} goTo="/story" said={false}>{look ? "Use the plain look" : "Wear its colours"}</ActButton>
          </div>
          <div className="flex min-h-14 items-center justify-between gap-3 text-[0.9375rem]">
            <p>No story at all.</p>
            <ActButton url="/api/story" method="POST" body={{ action: "choose", story: "off" }} goTo="/story" said="Story turned off">Turn the story off</ActButton>
          </div>
        </section>
      ) : story === "off" ? <p className="text-sm text-text-muted">The story is off. Home shows a new opponent each day.</p> : null}
    </div>
  );
}

/** All three, the one you are in first. */
function Choose({ places, current }: { places: Partial<Record<StoryId, number>>; current?: StoryId }) {
  return (
    <ul className="space-y-4">
      {[...STORY_IDS].sort((a, b) => Number(b === current) - Number(a === current)).map((id) => {
        const s = STORIES[id];
        return (
          <li key={id} data-tale={id} className={`overflow-hidden rounded-2xl border bg-surface text-text ${id === current ? "border-accent" : "border-border-strong"}`}>
            <Living moves={null}><Scene backdrop={ART[id].backdrop} /></Living>
            <div className="p-4">
              <h2 className="font-display text-xl font-semibold">{s.title}</h2>
              <p className="text-[0.8125rem] text-text-muted">{s.feel}</p>
              <p className="my-3 text-[0.9375rem] text-pretty text-text-secondary">{s.pitch}</p>
              {id === current ? <p className="flex min-h-11 items-center gap-2 text-[0.9375rem] font-semibold"><Check className="size-5 text-accent" strokeWidth={3} aria-hidden />You are in this one, chapter {places[id]}</p>
                : <ActButton url="/api/story" method="POST" body={{ action: "choose", story: id }} goTo="/story" variant="primary" said={false} aria-label={`${places[id] ? `Carry on from chapter ${places[id]}` : "Start this story"}: ${s.title}`}>{places[id] ? `Carry on from chapter ${places[id]}` : "Start this story"}</ActButton>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const Text = ({ scene }: { scene: SceneText }) => (
  <div className="space-y-3 text-pretty leading-relaxed">{scene.text.map((p, i) => <p key={i}>{p}</p>)}<p className="font-display font-semibold">{scene.last}</p></div>
);

const Fold = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <details><summary className="min-h-14 cursor-pointer py-4 text-[0.9375rem] font-medium">{label}</summary><div className="pb-4">{children}</div></details>
);

function Reading({ now, opened, today }: { now: StoryNow; opened: Awaited<ReturnType<typeof getOpened>>; today: string }) {
  const story = STORIES[now.id], here = opened.at(-1), earlier = opened.slice(0, -1);
  if (!here) return null;
  // Read the chapter first on the day it opens. After that the fight is what you came for.
  const readFirst = !now.boss || (now.openedOn === today && !now.won);
  const words = <>
    <p className="text-[0.8125rem] text-text-muted">{here.arc}, chapter {now.step}</p>
    <h2 className="mb-4 font-display text-2xl font-bold">{here.chapter.title}</h2>
    <Text scene={here.chapter} />
  </>;
  const chapter = <Card key="chapter" className={readFirst ? "cut-card p-5" : "p-5"}>{words}</Card>;
  const fight = now.boss ? <Boss key="boss" now={now} boss={now.boss} focal={!readFirst} /> : null;
  return (
    <>
      {now.mood ? <Card><Text scene={story[now.mood]} /></Card> : null}
      {readFirst ? [chapter, fight] : [fight, chapter]}
      <Next now={now} waiting={story.waiting} />
      {earlier.length ? (
        <div className="panels">
          <section aria-label="So far">
          <CardHeader title="So far" />
          <div className="-my-2 divide-y divide-border">
            {earlier.map(({ step, arc, chapter: c, boss }) => (
              <Fold key={step} label={`${step}. ${c.title}`}>
                <p className="mb-3 text-[0.8125rem] text-text-muted">{arc}</p>
                <Text scene={c} />
                {boss ? <><p className="mt-6 mb-3 text-[0.8125rem] text-text-muted">After {boss.name}</p><Text scene={boss.win} /></> : null}
              </Fold>
            ))}
          </div>
          </section>
        </div>
      ) : null}
    </>
  );
}

function Boss({ now, boss, focal }: { now: StoryNow; boss: NonNullable<StoryNow["boss"]>; focal: boolean }) {
  const foe = ART[now.id].foes[boss.id], moves = movesOf(foe), { fight } = boss, { left } = fight;
  const scene = <Scene backdrop={ART[now.id].backdrop} foe={foe} fallen={now.won} />;
  return (
    <Card className={focal ? "cut-card p-5" : undefined}>
      {now.won || left ? <Living moves={now.won ? null : moves}>{scene}</Living> : <LastBlow moves={moves} story={now.id} step={now.step}>{scene}</LastBlow>}
      <p className="mt-3 flex items-baseline justify-between gap-2">
        <span className="font-display text-2xl font-bold">{boss.name}</span>
        <span data-numeric className="shrink-0 text-[0.8125rem] text-text-muted">{now.won ? <span className="inline-flex items-center gap-1 text-good"><Check className="size-3.5" aria-hidden />Beaten, {BOSS_XP} XP</span> : `${left} of ${fight.full} health, ${daysText(fight.daysLeft)}`}</span>
      </p>
      {now.won ? <div className="mt-4"><Text scene={boss.win} /></div> : (
        <>
          <HealthBar of={boss.name} health={left / fight.full} />
          <p className="my-3 font-display text-base">“{lineOf(boss.says, fight, left)}”</p>
          <p className="text-[0.9375rem] text-text-secondary">{boss.how}</p>
          <p className="mt-1 text-[0.8125rem] text-text-muted">A try is {TRY_DAYS} days on which you do something. Rest days and days away use none.</p>
          {fight.lost ? <Fold label={fight.lost === 1 ? "How the last try ended" : `How try ${fight.lost} ended`}><Text scene={fight.lost === 1 ? boss.lose : boss.loseAgain} /></Fold> : null}
        </>
      )}
    </Card>
  );
}

function Next({ now, waiting }: { now: StoryNow; waiting: SceneText }) {
  const { next } = now;
  if (next.state === "boss") return null;
  if (next.state === "end") return <Card><Text scene={waiting} /></Card>;
  if (next.state === "ready") return <Card className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm">{arcOf(now.step + 1) === arcOf(now.step) ? `Chapter ${now.step + 1} is ready.` : `A new part begins with chapter ${now.step + 1}.`}</p><ActButton url="/api/story" method="POST" body={{ action: "open", story: now.id, step: now.step + 1 }} goTo="/story" variant="primary" said={false}>Read it</ActButton></Card>;
  const still = [next.logged < CHAPTER_DAYS ? `${CHAPTER_DAYS - next.logged} more day${CHAPTER_DAYS - next.logged === 1 ? "" : "s"} with something logged` : "", next.days ? `${next.days} day${next.days === 1 ? "" : "s"} to pass` : ""].filter(Boolean).join(", and ");
  return <p className="text-[0.9375rem] text-text-secondary">Chapter {now.step + 1} needs {still}.</p>;
}
