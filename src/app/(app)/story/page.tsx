import { lens } from "@/config/modules";
import { ModuleHeader } from "@/components/module-scaffold";
import { Check } from "lucide-react";
import { ART } from "@/components/story/art";
import { movesOf } from "@/components/story/moves";
import { LastBlow, Living } from "@/components/story/scenes";
import { Scene } from "@/components/story/sprite";
import { HealthBar } from "@/components/today/health-bar";
import { ActButton } from "@/components/ui/act-button";
import { Card } from "@/components/ui/card";
import { STORIES } from "@/content/story";
import { requireUser } from "@/lib/auth";
import { getUserPreferences } from "@/lib/queries/settings";
import { getOpened, getStory, getStoryPlaces, type StoryNow } from "@/lib/queries/story";
import { userToday } from "@/lib/queries/today";
import { arcOf, BOSS_XP, CHAPTER_DAYS, TRY_DAYS } from "@/lib/story/rules";
import { daysText, lineOf } from "@/lib/story/says";
import { STORY_IDS, type Scene as SceneText, type StoryId } from "@/lib/story/types";

export const metadata = { title: "Story" };

export default async function StoryPage() {
  const user = await requireUser(), today = userToday(user.timezone), { story, now } = await getStory(user.id, today), { look } = await getUserPreferences(user.id);
  return (
    <div className="space-y-4">
      <div>
        <ModuleHeader module={lens("story")} title={now ? STORIES[now.id].title : "Story"} />
        <p className="mt-1 text-sm text-text-secondary">{now ? STORIES[now.id].rule : "Pick one to follow. A new chapter opens about once a week, and every fourth ends in a boss that your habits wear down. You never lose anything, and you can switch whenever you like."}</p>
      </div>
      {now ? <Reading now={now} opened={await getOpened(user.id, now.id)} today={today} /> : <Choose places={await getStoryPlaces(user.id)} />}
      {now ? (
        <Card key={now.id} className="py-2">
          <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
            <p>{look ? "Atlas wears this story’s colours." : "Atlas has its plain look."}</p>
            <ActButton url="/api/story" method="POST" body={{ action: "look", on: !look }} goTo="/story" said={false}>{look ? "Use the plain look" : "Wear its colours"}</ActButton>
          </div>
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-text-secondary">Change story</summary>
            <p className="mt-1 mb-3 text-sm text-text-muted">Your place in this one is kept.</p>
            <Choose places={await getStoryPlaces(user.id)} current={now.id} />
            <ActButton url="/api/story" method="POST" body={{ action: "choose", story: "off" }} said="Story turned off">Turn the story off</ActButton>
          </details>
        </Card>
      ) : story === "off" ? <p className="text-sm text-text-muted">The story is off. Home shows a new opponent each day.</p> : null}
    </div>
  );
}

function Choose({ places, current }: { places: Partial<Record<StoryId, number>>; current?: StoryId }) {
  return (
    <ul className="space-y-4">
      {STORY_IDS.filter((id) => id !== current).map((id) => {
        const s = STORIES[id];
        return (
          <li key={id} data-tale={id} className="overflow-hidden text-text rounded-card border border-border bg-surface">
            <Living moves={null}><Scene backdrop={ART[id].backdrop} /></Living>
            <div className="p-4">
              <h2 className="font-display text-xl font-semibold">{s.title}</h2>
              <p className="text-xs text-text-muted">{s.feel}</p>
              <p className="my-3 text-sm text-text-secondary">{s.pitch}</p>
              <ActButton url="/api/story" method="POST" body={{ action: "choose", story: id }} goTo="/story" variant="primary" said={false} aria-label={`${places[id] ? `Carry on from chapter ${places[id]}` : "Start this story"}: ${s.title}`}>{places[id] ? `Carry on from chapter ${places[id]}` : "Start this story"}</ActButton>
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
  <details><summary className="min-h-11 cursor-pointer py-3 text-sm">{label}</summary><div className="pb-4">{children}</div></details>
);

function Reading({ now, opened, today }: { now: StoryNow; opened: Awaited<ReturnType<typeof getOpened>>; today: string }) {
  const story = STORIES[now.id], here = opened.at(-1), earlier = opened.slice(0, -1);
  if (!here) return null;
  const chapter = (
    <Card key="chapter">
      <p className="text-xs text-text-muted">{here.arc}, chapter {now.step}</p>
      <h2 className="mb-3 font-display text-xl font-semibold">{here.chapter.title}</h2>
      <Text scene={here.chapter} />
    </Card>
  );
  const fight = now.boss ? <Boss key="boss" now={now} boss={now.boss} /> : null;
  return (
    <>
      {now.mood ? <Card><Text scene={story[now.mood]} /></Card> : null}
      {/* Read the chapter first on the day it opens. After that the fight is what you came for. */}
      {now.openedOn === today && !now.won ? [chapter, fight] : [fight, chapter]}
      <Next now={now} waiting={story.waiting} />
      {earlier.length ? (
        <Card className="py-2">
          <h2 className="pt-2 text-sm font-semibold text-text-secondary">So far</h2>
          <div className="divide-y divide-border">
            {earlier.map(({ step, arc, chapter: c, boss }) => (
              <Fold key={step} label={`${step}. ${c.title}`}>
                <p className="mb-3 text-xs text-text-muted">{arc}</p>
                <Text scene={c} />
                {boss ? <><p className="mt-6 mb-3 text-xs text-text-muted">After {boss.name}</p><Text scene={boss.win} /></> : null}
              </Fold>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}

function Boss({ now, boss }: { now: StoryNow; boss: NonNullable<StoryNow["boss"]> }) {
  const foe = ART[now.id].foes[boss.id], moves = movesOf(foe), { fight } = boss, { left } = fight;
  const scene = <Scene backdrop={ART[now.id].backdrop} foe={foe} fallen={now.won} />;
  return (
    <Card>
      {now.won || left ? <Living moves={now.won ? null : moves}>{scene}</Living> : <LastBlow moves={moves} story={now.id} step={now.step}>{scene}</LastBlow>}
      <p className="mt-3 flex items-baseline justify-between gap-2">
        <span className="font-display text-xl font-semibold">{boss.name}</span>
        <span data-numeric className="shrink-0 text-xs text-text-muted">{now.won ? <span className="inline-flex items-center gap-1 text-good"><Check className="size-3.5" aria-hidden />Beaten, {BOSS_XP} XP</span> : `${left} of ${fight.full} health, ${daysText(fight.daysLeft)}`}</span>
      </p>
      {now.won ? <div className="mt-4"><Text scene={boss.win} /></div> : (
        <>
          <HealthBar of={boss.name} health={left / fight.full} />
          <p className="my-3 font-display">“{lineOf(boss.says, fight, left)}”</p>
          <p className="text-sm text-text-secondary">{boss.how}</p>
          <p className="mt-1 text-xs text-text-muted">A try is {TRY_DAYS} days on which you do something. Rest days and days away use none.</p>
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
  return <p className="px-1 text-sm text-text-muted">Chapter {now.step + 1} needs {still}.</p>;
}
